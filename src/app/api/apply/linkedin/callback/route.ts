import { NextResponse } from "next/server";
import { loadOpenRole } from "@/lib/apply-access";
import { setApplyCookie } from "@/lib/apply-cookie";
import {
  exchangeLinkedinCode,
  linkedinConfigured,
  readLinkedinState,
  setLinkedinPrefill,
} from "@/lib/linkedin-oauth";
import { prisma } from "@/lib/prisma";

function applyRedirect(request: Request, slug: string, linkedin?: string) {
  const url = new URL(`/apply/${slug}`, request.url);
  if (linkedin) url.searchParams.set("linkedin", linkedin);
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
      await setLinkedinPrefill(slug, profile.name, "");
      return applyRedirect(request, slug, "email");
    }

    const existing = await prisma.candidate.findFirst({
      where: { roleId: role.id, email: profile.email },
    });
    const candidate = existing
      ? await prisma.candidate.update({
          where: { id: existing.id },
          data: { name: profile.name, source: "inbound" },
        })
      : await prisma.candidate.create({
          data: {
            roleId: role.id,
            name: profile.name,
            email: profile.email,
            source: "inbound",
          },
        });

    await setApplyCookie(candidate.id, slug);
    await prisma.auditLog.create({
      data: {
        actor: candidate.id,
        action: "candidate.linkedin_signin",
        entity: candidate.id,
      },
    });
    return applyRedirect(request, slug, "ok");
  } catch {
    return applyRedirect(request, slug, "error");
  }
}
