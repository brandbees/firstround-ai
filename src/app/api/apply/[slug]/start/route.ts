import { NextResponse } from "next/server";
import { z } from "zod";
import { loadOpenRole } from "@/lib/apply-access";
import { attachApplyCookie, setApplyCookie } from "@/lib/apply-cookie";
import { clearLinkedinPrefill } from "@/lib/linkedin-oauth";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  linkedinUrl: z.string().trim().max(240).optional().or(z.literal("")),
  consent: z.literal(true),
});

function cleanLinkedin(value: string | undefined) {
  const url = value?.trim() ?? "";
  if (!url) return null;
  if (!/linkedin\.com/i.test(url)) return null;
  return url.startsWith("http") ? url : `https://${url}`;
}

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const role = await loadOpenRole(slug);
  if (!role) {
    return NextResponse.json({ error: "This role is not open" }, { status: 404 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Name, email, and consent are required" }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const linkedinUrl = cleanLinkedin(parsed.data.linkedinUrl);
  if (parsed.data.linkedinUrl?.trim() && !linkedinUrl) {
    return NextResponse.json({ error: "Enter a LinkedIn profile URL, or leave it blank" }, { status: 400 });
  }

  const existing = await prisma.candidate.findFirst({
    where: { roleId: role.id, email },
  });

  const candidate = existing
    ? await prisma.candidate.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name,
          linkedinUrl,
          consentAt: existing.consentAt ?? new Date(),
          source: "inbound",
        },
      })
    : await prisma.candidate.create({
        data: {
          roleId: role.id,
          name: parsed.data.name,
          email,
          linkedinUrl,
          source: "inbound",
          consentAt: new Date(),
        },
      });

  await setApplyCookie(candidate.id, slug);
  await clearLinkedinPrefill();
  await prisma.auditLog.create({
    data: {
      actor: candidate.id,
      action: "candidate.consent",
      entity: candidate.id,
    },
  });

  return attachApplyCookie(
    NextResponse.json({
      ok: true,
      candidate: {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        hasCv: Boolean(candidate.cvFileUrl),
      },
    }),
    candidate.id,
    slug,
  );
}
