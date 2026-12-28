import { NextResponse } from "next/server";
import { appUrl } from "@/lib/app-url";
import { loadCandidateForRole, loadOpenRole } from "@/lib/apply-access";
import { attachApplyCookie, setApplyCookie } from "@/lib/apply-cookie";
import { encodeInviteToken, invitePath } from "@/lib/invite";
import {
  attachLinkedinPrefill,
  exchangeLinkedinCode,
  linkedinConfigured,
  readLinkedinState,
  setLinkedinPrefill,
} from "@/lib/linkedin-oauth";
import { prisma } from "@/lib/prisma";

function applyRedirect(slug: string, token: string | null, linkedin?: string) {
  const url = appUrl(invitePath(slug, token));
  if (linkedin) url.searchParams.set("linkedin", linkedin);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const invite = state ? await readLinkedinState(state) : null;

  if (!invite) {
    return NextResponse.redirect(appUrl("/apply"));
  }

  const role = await loadOpenRole(invite.slug);
  const candidate = role ? await loadCandidateForRole(role.id, invite.candidateId) : null;
  const token = candidate
    ? encodeInviteToken({
        id: candidate.id,
        inviteNonce: candidate.inviteNonce,
        inviteExpiresAt: candidate.inviteExpiresAt,
        role: { slug: invite.slug },
      })
    : null;

  if (error || !code) {
    return applyRedirect(invite.slug, token, "denied");
  }
  if (!linkedinConfigured()) {
    return applyRedirect(invite.slug, token, "unconfigured");
  }
  if (!role || !candidate) {
    return NextResponse.redirect(appUrl("/apply"));
  }

  try {
    const profile = await exchangeLinkedinCode(code);
    if (!profile.name) {
      return applyRedirect(invite.slug, token, "error");
    }

    if (profile.email && profile.email.toLowerCase() !== candidate.email.toLowerCase()) {
      return applyRedirect(invite.slug, token, "error");
    }

    const linkedinUrl = profile.linkedinUrl || candidate.linkedinUrl || null;
    await prisma.candidate.update({
      where: { id: candidate.id },
      data: {
        name: profile.name,
        linkedinUrl,
      },
    });

    await setApplyCookie(candidate.id, invite.slug);
    await setLinkedinPrefill(invite.slug, profile.name, candidate.email, linkedinUrl ?? "");
    await prisma.auditLog.create({
      data: {
        actor: candidate.id,
        action: "candidate.linkedin_signin",
        entity: candidate.id,
      },
    });
    return attachLinkedinPrefill(
      attachApplyCookie(
        applyRedirect(invite.slug, token, profile.email ? "ok" : "email"),
        candidate.id,
        invite.slug,
      ),
      invite.slug,
      profile.name,
      candidate.email,
      linkedinUrl ?? "",
    );
  } catch {
    return applyRedirect(invite.slug, token, "error");
  }
}
