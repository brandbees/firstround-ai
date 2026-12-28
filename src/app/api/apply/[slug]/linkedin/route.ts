import { NextResponse } from "next/server";
import { appUrl } from "@/lib/app-url";
import { loadApplyCandidate, loadOpenRole } from "@/lib/apply-access";
import { encodeInviteToken, invitePath } from "@/lib/invite";
import {
  linkedinAuthorizeUrl,
  linkedinConfigured,
  setLinkedinState,
} from "@/lib/linkedin-oauth";

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const role = await loadOpenRole(slug);
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const applyUrl = appUrl(invitePath(slug, token || null));
  if (!role) {
    return NextResponse.redirect(appUrl(invitePath(slug)));
  }

  const loaded = await loadApplyCandidate(slug, token || null);
  if (!loaded?.candidate) {
    applyUrl.searchParams.set("linkedin", "error");
    return NextResponse.redirect(applyUrl);
  }

  const inviteToken =
    token ||
    encodeInviteToken({
      id: loaded.candidate.id,
      inviteNonce: loaded.candidate.inviteNonce,
      inviteExpiresAt: loaded.candidate.inviteExpiresAt,
      role: { slug },
    });
  const redirectUrl = appUrl(invitePath(slug, inviteToken));

  if (!linkedinConfigured()) {
    redirectUrl.searchParams.set("linkedin", "unconfigured");
    return NextResponse.redirect(redirectUrl);
  }

  const nonce = await setLinkedinState(slug, loaded.candidate.id);
  return NextResponse.redirect(linkedinAuthorizeUrl(nonce));
}
