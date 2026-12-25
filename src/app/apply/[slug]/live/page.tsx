import { notFound, redirect } from "next/navigation";
import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { candidateInterviewDone, candidateReady, loadApplyCandidate } from "@/lib/apply-access";
import { interviewCapSeconds } from "@/lib/cap";
import { VoiceRoom } from "@/app/voice/voice-room";
import { ApplyComplete } from "../apply-complete";

function workModeLabel(mode: string) {
  if (mode === "onsite") return "Onsite";
  if (mode === "hybrid") return "Hybrid";
  return "Remote";
}

export default async function ApplyLivePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await loadApplyCandidate(slug);
  if (!loaded) notFound();
  if (!candidateReady(loaded.candidate)) {
    redirect(`/apply/${slug}`);
  }

  const done = candidateInterviewDone(loaded.candidate);
  const locationLine = `${workModeLabel(loaded.role.workMode)} · ${loaded.role.location}`;

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
          <Wordmark />
          <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Candidate</p>
        </div>
      </header>
      {done && loaded.candidate ? (
        <ApplyComplete
          title={loaded.role.title}
          name={loaded.candidate.name}
          locationLine={locationLine}
        />
      ) : (
        <main className="mx-auto w-full px-4 py-8 md:px-8">
          <VoiceRoom
            capSeconds={interviewCapSeconds()}
            title={loaded.role.title}
            subtitle={`${locationLine} · Role Pack questions`}
            consentLocked
            allowRetry={false}
          />
        </main>
      )}
      <PoweredBy />
    </div>
  );
}
