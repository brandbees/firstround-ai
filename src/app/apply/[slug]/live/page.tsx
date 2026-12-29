import { notFound, redirect } from "next/navigation";
import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { candidateInterviewDone, candidateReady, candidateSavedCall, loadApplyCandidate } from "@/lib/apply-access";
import { plannedCallSeconds } from "@/lib/cap";
import { invitePath } from "@/lib/invite";
import { settleInterruptedInterview } from "@/lib/interview-interrupt";
import { VoiceRoom } from "@/app/voice/voice-room";
import { ApplyComplete } from "../apply-complete";
import { ApplyGuide, ApplySteps } from "../../apply-steps";
import { InviteSession } from "./invite-session";
import { interviewCapLabel } from "@/lib/cap";
import { interviewScriptFrom } from "@/lib/role-view";

function workModeLabel(mode: string) {
  if (mode === "onsite") return "Onsite";
  if (mode === "hybrid") return "Hybrid";
  return "Remote";
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ApplyLivePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { slug } = await params;
  const tokenParam = firstParam((await searchParams).t);
  let loaded = await loadApplyCandidate(slug, tokenParam || null);
  if (!loaded) notFound();
  if (loaded.candidate) {
    await settleInterruptedInterview(loaded.candidate.id);
    loaded = (await loadApplyCandidate(slug, tokenParam || null)) ?? loaded;
  }
  const token = tokenParam || null;
  if (!loaded.candidate || !candidateReady(loaded.candidate)) {
    redirect(invitePath(slug, token));
  }

  const done = candidateInterviewDone(loaded.candidate);
  const locationLine = `${workModeLabel(loaded.role.workMode)} · ${loaded.role.location}`;
  const capSeconds = plannedCallSeconds(loaded.role.interviewMinutes);
  const script = interviewScriptFrom(loaded.role.idealProfile?.interviewScriptJson);

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
          <Wordmark />
          <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Candidate</p>
        </div>
      </header>
      <InviteSession slug={slug} token={token}>
        {done && loaded.candidate ? (
          <ApplyComplete
            title={loaded.role.title}
            name={loaded.candidate.name}
            locationLine={locationLine}
            {...candidateSavedCall(loaded.candidate)}
          />
        ) : (
          <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
            <ApplySteps current="call" />
            <div className="mt-6">
              <ApplyGuide minutesLabel={interviewCapLabel(capSeconds)} />
            </div>
            <div className="mt-6">
              <VoiceRoom
                capSeconds={capSeconds}
                title={loaded.role.title}
                subtitle={`${locationLine} · Role Pack questions`}
                consentLocked
                allowRetry={false}
                questions={script.questions}
                rolePlay={script.rolePlay}
              />
            </div>
          </main>
        )}
      </InviteSession>
      <PoweredBy />
    </div>
  );
}
