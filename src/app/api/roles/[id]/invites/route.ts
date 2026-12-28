import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { encodeInviteToken, inviteExpiry, inviteIsActive, inviteUrl, newInviteNonce } from "@/lib/invite";
import { applyInviteUrl, sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

const bodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
});

const actionSchema = z.object({
  candidateId: z.string().trim().min(1),
  action: z.enum(["resend", "revoke", "regenerate"]),
});

async function loadOwnedOpenRole(roleId: string, ownerId: string) {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { id: true, ownerId: true, slug: true, status: true, title: true },
  });
  if (!role || role.ownerId !== ownerId || role.slug === SEED_ROLE_SLUG) return null;
  return role;
}

async function mailInvite(opts: {
  candidate: { id: string; name: string; email: string };
  role: { slug: string; title: string };
  token: string;
}) {
  const mailed = await sendMail({
    to: opts.candidate.email,
    subject: `Invite: ${opts.role.title} screening call`,
    text: [
      `Hello ${opts.candidate.name},`,
      "",
      `You are invited to a FirstRound AI screening call for ${opts.role.title}.`,
      `Open this link when you are ready: ${applyInviteUrl(opts.role.slug, opts.token)}`,
      "",
      "This link is personal. It expires in 7 days.",
    ].join("\n"),
  }).catch(() => ({ ok: false, skipped: false as const }));
  await prisma.candidate.update({
    where: { id: opts.candidate.id },
    data: { inviteMailSent: mailed.ok },
  });
  return mailed;
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await loadOwnedOpenRole(id, session.user.id);
  if (!role) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }
  if (role.status !== "open") {
    return NextResponse.json({ error: "Open the role before inviting candidates" }, { status: 400 });
  }

  const raw = await request.json().catch(() => null);
  const action = actionSchema.safeParse(raw);
  if (action.success) {
    const candidate = await prisma.candidate.findFirst({
      where: { id: action.data.candidateId, roleId: role.id, source: { not: "poc" } },
    });
    if (!candidate) {
      return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    }

    if (action.data.action === "revoke") {
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: { inviteNonce: null, inviteExpiresAt: new Date() },
      });
      await prisma.auditLog.create({
        data: { actor: session.user.id, action: "candidate.invite_revoke", entity: candidate.id },
      });
      return NextResponse.json({ ok: true });
    }

    const inviteNonce = action.data.action === "regenerate" || !inviteIsActive(candidate) ? newInviteNonce() : candidate.inviteNonce;
    const inviteExpiresAt =
      action.data.action === "regenerate" || !inviteIsActive(candidate) ? inviteExpiry() : candidate.inviteExpiresAt;
    const updated = await prisma.candidate.update({
      where: { id: candidate.id },
      data: { inviteNonce, inviteExpiresAt },
    });
    const token = encodeInviteToken({
      id: updated.id,
      inviteNonce: updated.inviteNonce,
      inviteExpiresAt: updated.inviteExpiresAt,
      role: { slug: role.slug },
    });
    if (!token) {
      return NextResponse.json({ error: "Could not update that invite" }, { status: 500 });
    }
    const mailed = await mailInvite({ candidate: updated, role, token });
    await prisma.auditLog.create({
      data: {
        actor: session.user.id,
        action: action.data.action === "regenerate" ? "candidate.invite_regenerate" : "candidate.invite_resend",
        entity: updated.id,
      },
    });
    return NextResponse.json({
      ok: true,
      inviteUrl: inviteUrl(role.slug, token),
      mailed: mailed.ok,
      mailSkipped: mailed.skipped,
    });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.candidate.findFirst({
    where: { roleId: role.id, email, source: { not: "poc" } },
  });

  const keepInvite = existing && inviteIsActive(existing);
  const inviteNonce = keepInvite ? existing.inviteNonce : newInviteNonce();
  const inviteExpiresAt = keepInvite ? existing.inviteExpiresAt : inviteExpiry();

  const candidate = existing
    ? await prisma.candidate.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name,
          source: existing.source === "inbound" ? "invite_manual" : existing.source,
          inviteNonce,
          inviteExpiresAt,
        },
      })
    : await prisma.candidate.create({
        data: {
          roleId: role.id,
          name: parsed.data.name,
          email,
          source: "invite_manual",
          inviteNonce: inviteNonce ?? randomBytes(16).toString("hex"),
          inviteExpiresAt: inviteExpiresAt ?? inviteExpiry(),
        },
      });

  const token = encodeInviteToken({
    id: candidate.id,
    inviteNonce: candidate.inviteNonce,
    inviteExpiresAt: candidate.inviteExpiresAt,
    role: { slug: role.slug },
  });
  if (!token) {
    return NextResponse.json({ error: "Could not create that invite" }, { status: 500 });
  }

  const mailed = await mailInvite({ candidate, role, token });

  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: existing ? "candidate.reinvite" : "candidate.invite",
      entity: candidate.id,
    },
  });

  return NextResponse.json({
    ok: true,
    inviteUrl: inviteUrl(role.slug, token),
    mailed: mailed.ok,
    mailSkipped: mailed.skipped,
    candidate: {
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
    },
  });
}
