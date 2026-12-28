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

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, ownerId: true, slug: true, status: true, title: true },
  });
  if (!role || role.ownerId !== session.user.id || role.slug === SEED_ROLE_SLUG) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }
  if (role.status !== "open") {
    return NextResponse.json({ error: "Open the role before inviting candidates" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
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

  const url = inviteUrl(role.slug, token);
  await sendMail({
    to: candidate.email,
    subject: `Invite: ${role.title} screening call`,
    text: [
      `Hello ${candidate.name},`,
      "",
      `You are invited to a FirstRound AI screening call for ${role.title}.`,
      `Open this link when you are ready: ${applyInviteUrl(role.slug, token)}`,
      "",
      "This link is personal. It expires in 7 days.",
    ].join("\n"),
  }).catch(() => undefined);

  await prisma.auditLog.create({
    data: {
      actor: session.user.id,
      action: existing ? "candidate.reinvite" : "candidate.invite",
      entity: candidate.id,
    },
  });

  return NextResponse.json({
    ok: true,
    inviteUrl: url,
    candidate: {
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
    },
  });
}
