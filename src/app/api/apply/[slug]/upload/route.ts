import { NextResponse } from "next/server";
import { loadApplySessionCandidate } from "@/lib/apply-access";
import { parseCvPdf } from "@/lib/cv-parse";
import { cvIdentityMismatch } from "@/lib/interview-complete";
import { isPdfBytes, MAX_CV_BYTES, saveCandidateCv } from "@/lib/cv-store";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const loaded = await loadApplySessionCandidate(slug);
  if (!loaded?.candidate) {
    return NextResponse.json({ error: "Start with your name and consent first" }, { status: 401 });
  }
  if (!loaded.candidate.consentAt) {
    return NextResponse.json({ error: "Consent is required before upload" }, { status: 400 });
  }

  const form = await request.formData();
  const file = form.get("cv");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Upload a PDF of your CV or LinkedIn profile" }, { status: 400 });
  }
  if (file.size > MAX_CV_BYTES) {
    return NextResponse.json({ error: "PDF must be 8 MB or smaller" }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isPdfBytes(bytes)) {
    return NextResponse.json({ error: "Only PDF files are accepted" }, { status: 415 });
  }

  let parsed;
  try {
    parsed = await parseCvPdf(bytes);
  } catch {
    return NextResponse.json({ error: "Could not read that PDF. Export it again and retry." }, { status: 400 });
  }

  const cvFileUrl = await saveCandidateCv(loaded.candidate.id, bytes);
  await prisma.candidate.update({
    where: { id: loaded.candidate.id },
    data: {
      cvFileUrl,
      parsedProfileJson: parsed,
    },
  });

  const mismatch = cvIdentityMismatch(loaded.candidate.email, parsed);
  return NextResponse.json({
    ok: true,
    parsed: {
      pages: parsed.pages,
      emails: parsed.emails,
      linkedinUrls: parsed.linkedinUrls,
      warning: mismatch
        ? "PDF email does not match the invited email. The hiring team will review it."
        : parsed.warning,
    },
  });
}
