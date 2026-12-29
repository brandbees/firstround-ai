"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { ApplyGuide, ApplySteps, type ApplyStepId } from "../apply-steps";

type Me = {
  name: string;
  email: string;
  linkedinUrl: string | null;
  hasConsent: boolean;
  hasCv: boolean;
  ready: boolean;
  completed: boolean;
  schedule: { scheduledAt: string; timezone: string } | null;
};

type Step = "details" | "upload" | "ready" | "schedule";

function formatWhen(iso: string, timezone: string) {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function localInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function linkedinMessage(notice: string | null) {
  if (notice === "ok") return "LinkedIn details filled in. Confirm consent, then continue.";
  if (notice === "email") return "LinkedIn did not share an email. Enter it below.";
  if (notice === "denied") return "LinkedIn sign-in was cancelled.";
  if (notice === "unconfigured") return "Sign in with LinkedIn is not configured yet.";
  if (notice === "error") return "Could not complete LinkedIn sign-in.";
  return null;
}

export function ApplyFlow({
  slug,
  inviteToken,
  linkedinEnabled,
  linkedinNotice,
  initialCandidate,
  initialPrefill,
  minutesLabel,
  heading,
  aside,
}: {
  slug: string;
  inviteToken: string | null;
  linkedinEnabled: boolean;
  linkedinNotice: string | null;
  initialCandidate: Me | null;
  initialPrefill: { name: string; email: string; linkedinUrl: string } | null;
  minutesLabel: string;
  heading?: ReactNode;
  aside?: ReactNode;
}) {
  const { toast } = useToast();
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    [],
  );
  const seeded = initialCandidate ?? null;
  const [loading, setLoading] = useState(!seeded && !initialPrefill);
  const [pending, setPending] = useState(false);
  const [step, setStep] = useState<Step>(
    seeded?.hasConsent ? (seeded.hasCv ? "ready" : "upload") : "details",
  );
  const [name, setName] = useState(seeded?.name ?? initialPrefill?.name ?? "");
  const [email, setEmail] = useState(seeded?.email ?? initialPrefill?.email ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(seeded?.linkedinUrl ?? initialPrefill?.linkedinUrl ?? "");
  const [linkedinSignedIn, setLinkedinSignedIn] = useState(
    linkedinNotice === "ok" || linkedinNotice === "email",
  );
  const [consent, setConsent] = useState(Boolean(seeded?.hasConsent));
  const [file, setFile] = useState<File | null>(null);
  const [me, setMe] = useState<Me | null>(seeded);
  const [when, setWhen] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const meUrl = inviteToken
      ? `/api/apply/${slug}/me?t=${encodeURIComponent(inviteToken)}`
      : `/api/apply/${slug}/me`;
    fetch(meUrl)
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as {
          candidate?: Me | null;
          prefill?: { name?: string; email?: string; linkedinUrl?: string } | null;
        } | null;
        if (cancelled) return;
        const candidate = body?.candidate ?? null;
        if (candidate) {
          setMe(candidate);
          setName(candidate.name);
          setEmail(candidate.email);
          setLinkedinUrl(candidate.linkedinUrl ?? "");
          setConsent(candidate.hasConsent);
          if (linkedinNotice === "ok" || linkedinNotice === "email") {
            setLinkedinSignedIn(true);
          }
          setStep(
            candidate.hasConsent
              ? candidate.hasCv
                ? "ready"
                : "upload"
              : "details",
          );
        } else if (body?.prefill) {
          setName(body.prefill.name ?? "");
          setEmail(body.prefill.email ?? "");
          setLinkedinUrl(body.prefill.linkedinUrl ?? "");
          setLinkedinSignedIn(true);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, inviteToken]);

  async function saveDetails() {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/apply/${slug}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, linkedinUrl, consent: true, inviteToken: inviteToken ?? "" }),
    });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setPending(false);
    if (!response.ok) {
      setError(body?.error ?? "Could not save your details");
      return;
    }
    toast("Details saved");
    setStep(me?.hasCv ? "ready" : "upload");
  }

  async function uploadCv() {
    if (!file) {
      setError("Choose a PDF first");
      return;
    }
    setPending(true);
    setError(null);
    const form = new FormData();
    form.set("cv", file);
    const response = await fetch(`/api/apply/${slug}/upload`, { method: "POST", body: form });
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      parsed?: { warning?: string | null };
    } | null;
    setPending(false);
    if (!response.ok) {
      setError(body?.error ?? "Could not upload that PDF");
      return;
    }
    toast(body?.parsed?.warning ? body.parsed.warning : "PDF uploaded");
    setMe((current) =>
      current
        ? { ...current, hasCv: true, ready: true }
        : {
            name,
            email,
            linkedinUrl: linkedinUrl || null,
            hasConsent: true,
            hasCv: true,
            ready: true,
            schedule: null,
            completed: false,
          },
    );
    setStep("ready");
  }

  async function bookSlot() {
    setPending(true);
    setError(null);
    const scheduledAt = new Date(when);
    const response = await fetch(`/api/apply/${slug}/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledAt: scheduledAt.toISOString(), timezone }),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      schedule?: { scheduledAt: string; timezone: string };
    } | null;
    setPending(false);
    if (!response.ok || !body?.schedule) {
      setError(body?.error ?? "Could not book that time");
      return;
    }
    setMe((current) => (current ? { ...current, schedule: body.schedule ?? null } : current));
    toast("Time booked");
    setStep("ready");
  }

  if (loading) {
    return (
      <div className="flex min-h-40 items-center justify-center text-secondary">
        <Spinner />
      </div>
    );
  }

  const currentStep: ApplyStepId =
    step === "details" ? "details" : step === "upload" ? "pdf" : "start";

  return (
    <div>
      <ApplySteps current={currentStep} />
      {heading ? <div className="mt-8">{heading}</div> : null}
      <div className="mt-6">
        <ApplyGuide minutesLabel={minutesLabel} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel className="relative p-6 lg:sticky lg:top-8">
      {pending ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/80">
          <Spinner />
        </div>
      ) : null}

      {linkedinMessage(linkedinNotice) ? (
        <p className="mb-5 text-[16px] leading-6 text-secondary">{linkedinMessage(linkedinNotice)}</p>
      ) : null}

      {step === "details" ? (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!consent) {
              setError("Consent is required before you continue");
              return;
            }
            void saveDetails();
          }}
        >
          <h2 className="text-[24px] font-semibold leading-8">Your details</h2>
          {linkedinSignedIn ? (
            <p className="rounded-lg border border-border bg-bg px-4 py-3 text-[16px] leading-6 text-secondary">
              Signed in with LinkedIn
            </p>
          ) : (
            <a
              href={
                inviteToken
                  ? `/api/apply/${slug}/linkedin?t=${encodeURIComponent(inviteToken)}`
                  : `/api/apply/${slug}/linkedin`
              }
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 text-text hover:bg-bg"
            >
              Sign in with LinkedIn
            </a>
          )}
          {!linkedinEnabled && !linkedinSignedIn ? (
            <p className="text-[16px] leading-6 text-secondary">
              LinkedIn sign-in needs app keys on the server. Confirm the invited details, then continue.
            </p>
          ) : null}
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            Full name
            <Input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} autoComplete="name" />
          </label>
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            Email
            <Input
              type="email"
              value={email}
              readOnly
              required
              autoComplete="email"
            />
          </label>
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            LinkedIn URL <span className="font-normal text-secondary">optional</span>
            <Input
              value={linkedinUrl}
              onChange={(event) => setLinkedinUrl(event.target.value)}
              placeholder="https://www.linkedin.com/in/you"
              autoComplete="url"
            />
            {linkedinSignedIn && !linkedinUrl ? (
              <span className="text-[16px] font-normal leading-6 text-secondary">
                LinkedIn did not share the profile URL. Add it here, or it can be read from your PDF.
              </span>
            ) : null}
          </label>
          <label className="flex cursor-pointer items-start gap-3 text-[18px] leading-7">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1.5 h-5 w-5"
            />
            I agree to mic use, a saved recording, and a transcript. An AI interviewer will ask the
            questions and draft a score. A person on the hiring team decides what happens next.{" "}
            <a href="/privacy" className="underline decoration-border underline-offset-4">
              Privacy
            </a>
          </label>
          {error ? <p className="text-[18px] leading-7 text-danger">{error}</p> : null}
          <Button type="submit" disabled={pending} className="w-full">
            Continue
          </Button>
        </form>
      ) : null}

      {step === "upload" ? (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void uploadCv();
          }}
        >
          <h2 className="text-[24px] font-semibold leading-8">Upload your PDF</h2>
          <p className="text-[18px] leading-7 text-secondary">
            Use a LinkedIn profile PDF or your CV. Maximum 8 MB.
          </p>
          <label className="flex cursor-pointer flex-col gap-2 text-[18px] font-medium leading-7">
            PDF file
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="w-full cursor-pointer rounded-lg border border-border bg-surface px-4 py-3 text-[16px] leading-6 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-bg file:px-3 file:py-1"
            />
          </label>
          {error ? <p className="text-[18px] leading-7 text-danger">{error}</p> : null}
          <Button type="submit" disabled={pending || !file} className="w-full">
            Upload PDF
          </Button>
          <button
            type="button"
            className="text-left text-[16px] font-medium leading-6 text-secondary hover:text-text"
            onClick={() => {
              setError(null);
              setStep("details");
            }}
          >
            Edit details
          </button>
        </form>
      ) : null}

      {step === "ready" ? (
        me?.completed ? (
          <div className="flex flex-col gap-5">
            <h2 className="text-[24px] font-semibold leading-8">Interview complete</h2>
            <p className="text-[18px] leading-7 text-secondary">
              Your interview is complete. Our team will review it and contact you by email about next
              steps.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <h2 className="text-[24px] font-semibold leading-8">Ready when you are</h2>
            <p className="text-[18px] leading-7 text-secondary">
              Your PDF is saved. Start the voice screen now, or book a later time. The call is{" "}
              {minutesLabel}. Answer on the point.
            </p>
            {me?.schedule ? (
              <p className="rounded-lg border border-border bg-bg px-4 py-3 text-[16px] leading-6">
                Booked for {formatWhen(me.schedule.scheduledAt, me.schedule.timezone)} ({me.schedule.timezone}).
              </p>
            ) : null}
            {error ? <p className="text-[18px] leading-7 text-danger">{error}</p> : null}
            <Button
              href={
                inviteToken
                  ? `/apply/${slug}/live?t=${encodeURIComponent(inviteToken)}`
                  : `/apply/${slug}/live`
              }
              className="w-full"
            >
              Start now
            </Button>
            <Button type="button" variant="secondary" className="w-full" onClick={() => setStep("schedule")}>
              {me?.schedule ? "Change time" : "Schedule"}
            </Button>
            <button
              type="button"
              className="text-left text-[16px] font-medium leading-6 text-secondary hover:text-text"
              onClick={() => {
                setError(null);
                setStep("upload");
              }}
            >
              Replace PDF
            </button>
          </div>
        )
      ) : null}

      {step === "schedule" ? (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void bookSlot();
          }}
        >
          <h2 className="text-[24px] font-semibold leading-8">Book a time</h2>
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            Date and time
            <Input
              type="datetime-local"
              value={when}
              min={localInputValue(new Date(Date.now() + 5 * 60 * 1000))}
              onChange={(event) => setWhen(event.target.value)}
              required
            />
          </label>
          <p className="text-[16px] leading-6 text-secondary">Timezone: {timezone}</p>
          {error ? <p className="text-[18px] leading-7 text-danger">{error}</p> : null}
          <Button type="submit" disabled={pending} className="w-full">
            Confirm time
          </Button>
          <button
            type="button"
            className="text-left text-[16px] font-medium leading-6 text-secondary hover:text-text"
            onClick={() => {
              setError(null);
              setStep("ready");
            }}
          >
            Back
          </button>
        </form>
      ) : null}
        </Panel>
        {aside}
      </div>
    </div>
  );
}
