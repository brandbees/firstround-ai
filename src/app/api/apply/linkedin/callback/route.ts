import { NextResponse } from "next/server";
import { loadOpenRole } from "@/lib/apply-access";
import { attachApplyCookie, setApplyCookie } from "@/lib/apply-cookie";
import {
  attachLinkedinPrefill,
  encodeLinkedinRestore,
  exchangeLinkedinCode,
  linkedinConfigured,
  readLinkedinState,
  setLinkedinPrefill,
} from "@/lib/linkedin-oauth";
import { prisma } from "@/lib/prisma";

function applyRedirect(request: Request, slug: string, linkedin?: string, rid?: string) {
  const url = new URL(`/apply/${slug}`, request.url);
  if (linkedin) url.searchParams.set("linkedin", linkedin);
  if (rid) url.searchParams.set("rid", rid);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const slug = state ? await readLinkedinState(state) : null;

  if (!slug) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (error || !code) {
    return applyRedirect(request, slug, "denied");
  }
  if (!linkedinConfigured()) {
    return applyRedirect(request, slug, "unconfigured");
  }

  const role = await loadOpenRole(slug);
  if (!role) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  try {
    const profile = await exchangeLinkedinCode(code);
    if (!profile.name) {
      return applyRedirect(request, slug, "error");
    }

    if (!profile.email) {
      await setLinkedinPrefill(slug, profile.name, "", profile.linkedinUrl);
      return attachLinkedinPrefill(
        applyRedirect(
          request,
          slug,
          "email",
          encodeLinkedinRestore({
            slug,
            name: profile.name,
            linkedinUrl: profile.linkedinUrl,
          }),
        ),
        slug,
        profile.name,
        "",
        profile.linkedinUrl,
      );
    }

    const existing = await prisma.candidate.findFirst({
      where: { roleId: role.id, email: profile.email },
    });
    const linkedinUrl = profile.linkedinUrl || existing?.linkedinUrl || null;
    const candidate = existing
      ? await prisma.candidate.update({
          where: { id: existing.id },
          data: { name: profile.name, source: "inbound", linkedinUrl },
        })
      : await prisma.candidate.create({
          data: {
            roleId: role.id,
            name: profile.name,
            email: profile.email,
            source: "inbound",
            linkedinUrl,
          },
        });

    await setApplyCookie(candidate.id, slug);
    await setLinkedinPrefill(slug, profile.name, profile.email, linkedinUrl ?? "");
    await prisma.auditLog.create({
      data: {
        actor: candidate.id,
        action: "candidate.linkedin_signin",
        entity: candidate.id,
      },
    });
    return attachLinkedinPrefill(
      attachApplyCookie(
        applyRedirect(
          request,
          slug,
          "ok",
          encodeLinkedinRestore({
            slug,
            candidateId: candidate.id,
            name: profile.name,
            email: profile.email,
            linkedinUrl: linkedinUrl ?? "",
          }),
        ),
        candidate.id,
        slug,
      ),
      slug,
      profile.name,
      profile.email,
      linkedinUrl ?? "",
    );
  } catch {
    return applyRedirect(request, slug, "error");
  }
}
