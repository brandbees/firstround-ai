import { NextResponse } from "next/server";
import { loadOpenRole } from "@/lib/apply-access";
import {
  linkedinAuthorizeUrl,
  linkedinConfigured,
  setLinkedinState,
} from "@/lib/linkedin-oauth";

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const role = await loadOpenRole(slug);
  const applyUrl = new URL(`/apply/${slug}`, request.url);
  if (!role) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (!linkedinConfigured()) {
    applyUrl.searchParams.set("linkedin", "unconfigured");
    return NextResponse.redirect(applyUrl);
  }

  const nonce = await setLinkedinState(slug);
  return NextResponse.redirect(linkedinAuthorizeUrl(nonce));
}
