"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

type Estimate = {
  title: string;
  workMode: string;
  location: string;
  currency: string;
  market: string;
  baseMin: number;
  baseMax: number;
  commissionNotes: string;
  perks: string[];
  label: string;
};

function workModeLabel(mode: string) {
  if (mode === "onsite") return "Onsite";
  if (mode === "hybrid") return "Hybrid";
  return "Remote";
}

function money(currency: string, value: number) {
  return `${currency} ${value.toLocaleString("en-US")}`;
}

export function BenchmarkForm() {
  const [sentence, setSentence] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const canSubmit = sentence.trim().length >= 8;

  async function submit() {
    setPending(true);
    setError(null);
    const response = await fetch("/api/benchmark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence: sentence.trim() }),
    });
    const body = (await response.json().catch(() => null)) as
      | { estimate?: Estimate; error?: string }
      | null;
    setPending(false);
    if (!response.ok || !body?.estimate) {
      setEstimate(null);
      setError(body?.error ?? "Could not build that estimate");
      return;
    }
    setEstimate(body.estimate);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
      <Panel className="relative p-6 md:p-8">
        {pending ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/80">
            <p className="flex items-center gap-3 text-[18px] font-medium leading-7">
              <Spinner />
              Building the estimate
            </p>
          </div>
        ) : null}
        <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
          Role brief
          <Textarea
            className="min-h-40 bg-bg"
            value={sentence}
            onChange={(event) => setSentence(event.target.value)}
            maxLength={240}
            disabled={pending}
            placeholder="Customer support lead, remote, Pakistan"
          />
        </label>
        <div className="mt-2 flex items-center justify-between gap-3 text-[16px] leading-6 text-secondary">
          <p>Title, location, and work mode are enough</p>
          <p className="tabular-nums">{sentence.trim().length}/240</p>
        </div>
        {error ? <p className="mt-4 text-[18px] leading-7 text-danger">{error}</p> : null}
        <div className="mt-6">
          <Button type="button" disabled={!canSubmit || pending} onClick={() => void submit()} className="w-full sm:w-auto">
            Get estimate
          </Button>
        </div>
      </Panel>

      <Panel className="p-6 md:p-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[24px] font-semibold leading-8">Pay</h2>
          <p className="text-[16px] font-medium leading-6 text-accent">Estimate</p>
        </div>
        {estimate ? (
          <>
            <p className="mt-4 text-[18px] font-medium leading-7">{estimate.title}</p>
            <p className="mt-1 text-[16px] leading-6 text-secondary">
              {workModeLabel(estimate.workMode)} · {estimate.location} · {estimate.market}
            </p>
            <p className="mt-6 text-[32px] font-semibold leading-10 tabular-nums">
              {money(estimate.currency, estimate.baseMin)} – {money(estimate.currency, estimate.baseMax)}
            </p>
            <p className="mt-2 text-[16px] leading-6 text-secondary">Monthly base. AI estimate, not a market quote.</p>
            <p className="mt-6 text-[18px] leading-7">{estimate.commissionNotes}</p>
            <ul className="mt-6 flex flex-col border-t border-border">
              {estimate.perks.map((perk) => (
                <li key={perk} className="border-b border-border py-3 text-[18px] leading-7 last:border-b-0">
                  {perk}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-4 text-[18px] leading-7 text-secondary">
            The range, commission note, and perks will show here after you submit a brief.
          </p>
        )}
      </Panel>
    </div>
  );
}
