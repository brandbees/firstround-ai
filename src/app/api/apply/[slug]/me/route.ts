import { NextResponse } from "next/server";
import { candidateInterviewDone, candidateReady, loadApplyCandidate } from "@/lib/apply-access";
import { readLinkedinPrefill } from "@/lib/linkedin-oauth";
import { sendDueReminders } from "@/lib/reminders";

export async function GET(_request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const loaded = await loadApplyCandidate(slug);
  if (!loaded) {
    return NextResponse.json({ error: "This role is not open" }, { status: 404 });
  }

  const { candidate } = loaded;
  if (candidate) {
    await sendDueReminders(candidate.id).catch(() => undefined);
  }

  const schedule = candidate?.schedules[0] ?? null;
  const prefill = candidate ? null : await readLinkedinPrefill(slug);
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
