"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/ui/tabs";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import type { ScoreCategory, ScoreQuote } from "@/lib/score";

const TABS = [
  { id: "rubric", label: "Scoring" },
  { id: "quotes", label: "Key quotes" },
  { id: "transcript", label: "Transcript" },
];

function asScoreTab(value: string) {
  return value === "quotes" || value === "transcript" ? value : "rubric";
}

function copyText(text: string) {
  const fallback = () => {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  };

  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(fallback);
  }
  fallback();
  return Promise.resolve();
}

function jumpMatch(line: string, jump: string) {
  const needle = jump.trim().toLowerCase();
  if (!needle) return false;
  const hay = line.toLowerCase();
  return hay.includes(needle) || needle.includes(hay);
}

export function ScorecardPanels({
  initialTab,
  jump,
  categories,
  quotes,
  lines,
}: {
  initialTab: string;
  jump: string;
  categories: ScoreCategory[];
  quotes: ScoreQuote[];
  lines: { role: string; text: string; at?: number }[];
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState(jump ? "transcript" : asScoreTab(initialTab));
  const [copied, setCopied] = useState(false);
  const [activeJump, setActiveJump] = useState(jump);
  const transcriptText = lines.map((line) => `${line.role}: ${line.text}`).join("\n\n");
  const jumpIndex = activeJump ? lines.findIndex((line) => jumpMatch(line.text, activeJump)) : -1;

  useEffect(() => {
    if (tab !== "transcript" || jumpIndex < 0) return;
    const node = document.getElementById(`transcript-line-${jumpIndex}`);
    node?.scrollIntoView({ block: "center" });
  }, [tab, jumpIndex]);

  function selectTab(next: string, nextJump = "") {
    const value = asScoreTab(next);
    setTab(value);
    setActiveJump(nextJump);
    const params = new URLSearchParams(window.location.search);
    if (value === "rubric") params.delete("tab");
    else params.set("tab", value);
    if (nextJump) params.set("jump", nextJump);
    else params.delete("jump");
    const query = params.toString();
    window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }

  async function copyTranscript() {
    if (!transcriptText) return;
    try {
      await copyText(transcriptText);
      setCopied(true);
      toast("Transcript copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Could not copy transcript", "error");
    }
  }

  return (
    <div>
      <Tabs tabs={TABS} value={tab} onChange={selectTab} />

      {tab === "rubric" ? (
        <Panel className="mt-6 p-6">
          <h2 className="text-[24px] font-semibold leading-8">Scoring</h2>
          {categories.length === 0 ? (
            <p className="mt-4 text-[18px] leading-7 text-secondary">No category scores yet.</p>
          ) : (
            <ul className="mt-6 divide-y divide-border">
              {categories.map((row) => (
                <li key={row.name} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[18px] font-medium leading-7">{row.name}</p>
                    <p className="text-[18px] tabular-nums leading-7">
                      {row.score}
                      <span className="ml-2 text-[16px] text-secondary">w{row.weight}</span>
                    </p>
                  </div>
                  {row.note ? <p className="mt-2 text-[16px] leading-6 text-secondary">{row.note}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {tab === "quotes" ? (
        <Panel className="mt-6 p-6">
          <h2 className="text-[24px] font-semibold leading-8">Key quotes</h2>
          {quotes.length === 0 ? (
            <p className="mt-4 text-[18px] leading-7 text-secondary">No quotes saved.</p>
          ) : (
            <ul className="mt-6 flex flex-col gap-5">
              {quotes.map((row) => (
                <li key={row.quote}>
                  <button
                    type="button"
                    onClick={() => selectTab("transcript", row.quote)}
                    className="cursor-pointer text-left text-[18px] leading-7 hover:text-accent"
                  >
                    “{row.quote}”
                  </button>
                  {row.why ? <p className="mt-1 text-[16px] leading-6 text-secondary">{row.why}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {tab === "transcript" ? (
        <Panel className="mt-6 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[24px] font-semibold leading-8">Transcript</h2>
            {lines.length > 0 ? (
              <button
                type="button"
                onClick={() => void copyTranscript()}
                aria-label={copied ? "Transcript copied" : "Copy transcript"}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-text hover:bg-bg"
              >
                {copied ? <Check className="h-5 w-5 text-accent" /> : <Copy className="h-5 w-5" />}
              </button>
            ) : null}
          </div>
          {lines.length === 0 ? (
            <p className="mt-4 text-[18px] leading-7 text-secondary">No transcript saved.</p>
          ) : (
            <ol className="mt-6 flex flex-col gap-4">
              {lines.map((line, index) => (
                <li
                  key={`${line.role}-${index}`}
                  id={`transcript-line-${index}`}
                  className={index === jumpIndex ? "rounded-lg bg-bg px-3 py-2" : undefined}
                >
                  <p className="text-[14px] font-medium leading-5 text-secondary">
                    {line.role}
                    {typeof line.at === "number" ? ` · ${Math.round(line.at)}s` : ""}
                  </p>
                  <p className="mt-1 text-[18px] leading-7">{line.text}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
