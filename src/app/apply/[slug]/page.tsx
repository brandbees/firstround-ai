import { notFound, redirect } from "next/navigation";
import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { Panel } from "@/components/ui/panel";
import { ToastProvider } from "@/components/ui/toast";
import {
  candidateInterviewDone,
  candidateReady,
  candidateSavedCall,
  loadApplyCandidate,
} from "@/lib/apply-access";
import { encodeInviteToken, inviteLivePath } from "@/lib/invite";
import { prisma } from "@/lib/prisma";
import { linkedinConfigured, readLinkedinPrefill } from "@/lib/linkedin-oauth";
import { interviewCapLabel } from "@/lib/cap";
import { ApplyComplete } from "./apply-complete";
import { ApplyFlow } from "./apply-flow";

function workModeLabel(mode: string) {
  if (mode === "onsite") return "Onsite";
  if (mode === "hybrid") return "Hybrid";
  return "Remote";
}

const notes = [
  {
    title: "Quiet room",
    body: "Background noise makes the transcript harder to score.",
  },
  {
    title: "Working microphone",
    body: "The browser will ask for microphone access before recording.",
  },
  {
    title: "PDF first",
    body: "Upload a LinkedIn profile PDF or CV before the call.",
  },
];

function callSteps(capLabel: string) {
  return [
    {
      n: "1",
      title: "Consent and PDF",
      body: "Share your name, agree to recording, then upload a PDF.",
    },
    {
      n: "2",
      title: "Start now or book",
      body: "Open the live room immediately, or pick a later time.",
    },
    {
      n: "3",
      title: `${capLabel}, then stop`,
      body: "The call ends when time is up. You do not need to hang up.",
    },
  ];
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function ApplyHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
        <Wordmark />
        <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Candidate</p>
      </div>
    </header>
  );
}

export default async function ApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ linkedin?: string; rid?: string; t?: string | string[] }>;
}) {
  const { slug } = await params;
  const raw = await searchParams;
  const linkedin = firstParam(raw.linkedin);
  const token = firstParam(raw.t);
  const loaded = await loadApplyCandidate(slug, token || null);

  if (!loaded) {
    notFound();
  }

  const { role } = loaded;
  const candidate = loaded.candidate;
  const inviteToken =
    token ||
    (candidate
      ? encodeInviteToken({
          id: candidate.id,
          inviteNonce: candidate.inviteNonce,
          inviteExpiresAt: candidate.inviteExpiresAt,
          role: { slug },
        })
      : null);
  const prefill = candidate ? await readLinkedinPrefill(slug) : null;
  const schedule = candidate?.schedules[0] ?? null;
  const locationLine = `${workModeLabel(role.workMode)} · ${role.location}`;
  const capLabel = interviewCapLabel();

  if (!candidate) {
    return (
      <div className="min-h-screen bg-bg text-text">
        <ApplyHeader />
        <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
          <h1 className="text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
            {role.title}
          </h1>
          <p className="mt-3 text-[18px] leading-7 text-secondary">{locationLine}</p>
          <Panel className="mt-8 p-6 md:p-8">
            <h2 className="text-[24px] font-semibold leading-8">Invite required</h2>
            <p className="mt-3 text-[18px] leading-7 text-text">
              {loaded.inviteInvalid
                ? "This invite link is invalid or expired. Ask the hiring team for a new link."
                : "This screening is invite only. Open the personal link from your invitation."}
            </p>
          </Panel>
        </main>
        <PoweredBy />
      </div>
    );
  }

  const openCall = await prisma.interviewSession.findFirst({
    where: { candidateId: candidate.id, status: "in_progress" },
    select: { id: true },
  });
  if (openCall) {
    redirect(inviteLivePath(slug, inviteToken));
  }

  if (candidateInterviewDone(candidate) && candidate) {
    return (
      <div className="min-h-screen bg-bg text-text">
        <ApplyHeader />
        <ApplyComplete
          title={role.title}
          name={candidate.name}
          locationLine={locationLine}
          {...candidateSavedCall(candidate)}
        />
        <PoweredBy />
      </div>
    );
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-bg text-text">
        <ApplyHeader />

        <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
          <h1 className="text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
            {role.title}
          </h1>
          <p className="mt-3 flex flex-col gap-1 text-[18px] leading-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
            <span>{locationLine}</span>
            <span className="hidden text-border sm:inline" aria-hidden>
              |
            </span>
            <span className="whitespace-nowrap">Voice screen · {capLabel}</span>
          </p>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <Panel className="p-6 md:p-8">
              <h2 className="text-[24px] font-semibold leading-8">Before you start</h2>
              <p className="mt-3 text-[18px] leading-7 text-secondary">
                This is a first screen for the role, not a full interview. Sit somewhere quiet, and keep
                this tab open on a laptop or phone with a working microphone.
              </p>
              <ul className="mt-6 flex flex-col">
                {notes.map((note, index) => (
                  <li
                    key={note.title}
                    className={`py-4 ${index === 0 ? "pt-0" : "border-t border-border"}`}
                  >
                    <p className="text-[18px] font-medium leading-7">{note.title}</p>
                    <p className="text-[18px] leading-7 text-secondary">{note.body}</p>
                  </li>
                ))}
              </ul>
              <ol className="mt-6 flex flex-col border-t border-border">
                {callSteps(capLabel).map((step) => (
                  <li
                    key={step.n}
                    className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 border-b border-border py-4 last:border-b-0 last:pb-0"
                  >
                    <span className="pt-0.5 text-[16px] font-medium tabular-nums leading-6 text-secondary">
                      {step.n}
                    </span>
                    <div>
                      <p className="text-[18px] font-medium leading-7">{step.title}</p>
                      <p className="mt-1 text-[16px] leading-6 text-secondary">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>

            <Panel className="p-6 lg:sticky lg:top-8">
              <ApplyFlow
                slug={slug}
                inviteToken={inviteToken}
                linkedinEnabled={linkedinConfigured()}
                linkedinNotice={linkedin || null}
                initialCandidate={{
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
                }}
                initialPrefill={
                  prefill
                    ? {
                        name: prefill.name,
                        email: candidate.email,
                        linkedinUrl: prefill.linkedinUrl,
                      }
                    : {
                        name: candidate.name,
                        email: candidate.email,
                        linkedinUrl: candidate.linkedinUrl ?? "",
                      }
                }
              />
            </Panel>
          </div>
        </main>
        <PoweredBy />
      </div>
    </ToastProvider>
  );
}
