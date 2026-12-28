import { NextResponse } from "next/server";
import {
  candidateInterviewDone,
  candidateReady,
  loadApplyCandidate,
} from "@/lib/apply-access";
import { setApplyCookie } from "@/lib/apply-cookie";
import { sendDueReminders } from "@/lib/reminders";

export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const loaded = await loadApplyCandidate(slug, token || null);
  if (!loaded) {
    return NextResponse.json({ error: "This role is not open" }, { status: 404 });
  }
  if (token && loaded.inviteInvalid) {
    return NextResponse.json({ error: "This invite link is invalid or expired" }, { status: 401 });
  }

  const candidate = loaded.candidate;
  if (candidate) {
    await setApplyCookie(candidate.id, slug);
    await sendDueReminders(candidate.id).catch(() => undefined);
  }

  const schedule = candidate?.schedules[0] ?? null;
  return NextResponse.json({
    inviteRequired: !candidate,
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
