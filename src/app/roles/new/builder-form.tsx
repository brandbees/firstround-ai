"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LocationSearch, type PlacePick } from "@/components/location-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

function lines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

const nextSteps = [
  { n: "1", title: "Draft the JD", body: "The brief becomes a role you can edit." },
  { n: "2", title: "Review and save", body: "Fix title, pay, must-haves, and dealbreakers." },
  { n: "3", title: "Build the pack", body: "Questions and scoring stay with that role." },
];

const WORK_MODES = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
] as const;

export function BuilderForm() {
  const router = useRouter();
  const [need, setNeed] = useState("");
  const [location, setLocation] = useState("");
  const [place, setPlace] = useState<PlacePick | null>(null);
  const [workMode, setWorkMode] = useState<(typeof WORK_MODES)[number]["value"] | "">("");
  const [experienceYears, setExperienceYears] = useState("");
  const [redFlags, setRedFlags] = useState("");
  const [pending, setPending] = useState(false);
  const { toast } = useToast();
  const years = Number(experienceYears);
  const yearsOk = experienceYears.trim() !== "" && Number.isInteger(years) && years >= 0 && years <= 40;
  const canDraft = need.trim().length >= 12 && location.trim().length >= 2 && Boolean(workMode) && yearsOk;

  async function draftJd() {
    if (!workMode || !yearsOk) return;
    setPending(true);
    const res = await fetch("/api/builder/jd", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        need: need.trim(),
        location: location.trim(),
        workMode,
        experienceYears: years,
        redFlags: lines(redFlags),
      }),
    });
    const body = (await res.json().catch(() => null)) as { role?: { id?: string }; error?: string } | null;
    setPending(false);
    if (!res.ok || !body?.role?.id) {
      toast(body?.error ?? "Could not draft the JD", "error");
      return;
    }
    toast("JD drafted");
    router.push(`/roles/${body.role.id}`);
    router.refresh();
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.75fr)]">
      <Panel className="relative p-6 md:p-8">
        {pending ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/80">
            <p className="flex items-center gap-3 text-[18px] font-medium leading-7">
              <Spinner />
              Drafting the JD
            </p>
          </div>
        ) : null}

        <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
          Role brief
          <Textarea
            className="min-h-48 bg-bg"
            value={need}
            onChange={(event) => setNeed(event.target.value)}
            maxLength={500}
            disabled={pending}
            placeholder="What this person will do, and who they work with"
          />
        </label>
        <div className="mt-2 flex items-center justify-between gap-3 text-[16px] leading-6 text-secondary">
          <p>A short brief is enough. Must-haves come from the JD.</p>
          <p className="tabular-nums">{need.trim().length}/500</p>
        </div>

        <div className="mt-6 grid gap-5">
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            Location
            <LocationSearch
              value={location}
              place={place}
              disabled={pending}
              onChange={(next, nextPlace) => {
                setLocation(next);
                setPlace(nextPlace);
              }}
            />
          </label>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
              Work mode
              <select
                className="h-12 rounded-lg border border-border bg-surface px-4 text-[18px] leading-7"
                value={workMode}
                disabled={pending}
                onChange={(event) =>
                  setWorkMode(event.target.value as (typeof WORK_MODES)[number]["value"] | "")
                }
              >
                <option value="">Select work mode</option>
                {WORK_MODES.map((mode) => (
                  <option key={mode.value} value={mode.value}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
              Experience
              <span className="flex items-center gap-3">
                <Input
                  className="bg-bg"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={40}
                  step={1}
                  value={experienceYears}
                  disabled={pending}
                  placeholder="0"
                  onChange={(event) => setExperienceYears(event.target.value)}
                />
                <span className="shrink-0 text-[16px] font-normal leading-6 text-secondary">years</span>
              </span>
            </label>
          </div>
          <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
            Dealbreakers
            <span className="text-[16px] font-normal leading-6 text-secondary">Optional, one per line</span>
            <Textarea
              className="min-h-36 bg-bg"
              value={redFlags}
              onChange={(event) => setRedFlags(event.target.value)}
              disabled={pending}
              placeholder="What would rule someone out"
            />
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <p className="text-[16px] leading-6 text-secondary">
            {canDraft
              ? "Ready to draft the JD"
              : "Add the brief, location, work mode, and years to continue"}
          </p>
          <Button className="w-full sm:w-auto" disabled={pending || !canDraft} onClick={() => void draftJd()}>
            {pending ? (
              <>
                <Spinner className="mr-2" />
                Drafting the JD
              </>
            ) : (
              "Draft JD"
            )}
          </Button>
        </div>
      </Panel>

      <Panel className="p-6 md:p-8">
        <h2 className="text-[24px] font-semibold leading-8">After this</h2>
        <p className="mt-2 text-[16px] leading-6 text-secondary">
          Nothing is published until you open the role
        </p>
        <ol className="mt-6 flex flex-col">
          {nextSteps.map((step, index) => (
            <li
              key={step.n}
              className={`grid grid-cols-[28px_minmax(0,1fr)] gap-3 py-4 ${
                index === 0 ? "pt-0" : "border-t border-border"
              } ${index === nextSteps.length - 1 ? "pb-0" : ""}`}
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
    </div>
  );
}
