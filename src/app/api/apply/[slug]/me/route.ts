import { NextResponse } from "next/server";
import {
  candidateInterviewDone,
  candidateReady,
  loadApplyCandidate,
  loadCandidateForRole,
} from "@/lib/apply-access";
import { setApplyCookie } from "@/lib/apply-cookie";
import { decodeLinkedinRestore, readLinkedinPrefill } from "@/lib/linkedin-oauth";
import { sendDueReminders } from "@/lib/reminders";

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const loaded = await loadApplyCandidate(slug);
  if (!loaded) {
    return NextResponse.json({ error: "This role is not open" }, { status: 404 });
  }

  const rid = new URL(request.url).searchParams.get("rid") ?? "";
  const restored = !loaded.candidate && rid ? decodeLinkedinRestore(rid, slug) : null;
  const restoredCandidate = restored?.candidateId
    ? await loadCandidateForRole(loaded.role.id, restored.candidateId)
    : null;
  if (restoredCandidate) {
    await setApplyCookie(restoredCandidate.id, slug);
  }

  const candidate = loaded.candidate ?? restoredCandidate;
  if (candidate) {
    await sendDueReminders(candidate.id).catch(() => undefined);
  }

  const schedule = candidate?.schedules[0] ?? null;
  const prefill = candidate
    ? null
    : restored
      ? {
          name: restored.name,
          email: restored.email,
          linkedinUrl: restored.linkedinUrl,
        }
      : await readLinkedinPrefill(slug);
  return NextResponse.json({
    prefill,
    candidate: candidate
      ? {
          name: candidate.name,
          email: candidate.email,
          linkedinUrl: candidate.linkedinUrl,
          hasConsent: Boolean(candidate.consentAt),
          hasCv: Boolean(candidate.cvFileUrl),
          ready: candidateReady(candidate),
          completed: candidateInterviewDone(candidate),
          schedule: schedule
            ? {
                scheduledAt: schedule.scheduledAt.toISOString(),
                timezone: schedule.timezone,
              }
            : null,
        }
      : null,
  });
}
