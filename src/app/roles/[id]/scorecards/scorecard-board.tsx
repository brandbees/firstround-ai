"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import type { ScorecardPayload } from "@/lib/scorecard-query";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "completed", label: "Completed" },
  { value: "expired", label: "Time ended" },
  { value: "aborted", label: "Could not connect" },
];

const SCORE_OPTIONS = [
  { value: "all", label: "All scores" },
  { value: "high", label: "70 and above" },
  { value: "mid", label: "40 to 69" },
  { value: "low", label: "Below 40" },
  { value: "none", label: "No score" },
];

function scorecardQuery(filters: { q: string; status: string; score: string; page: number }) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.score !== "all") params.set("score", filters.score);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function ScorecardBoard({
  roleId,
  initial,
}: {
  roleId: string;
  initial: ScorecardPayload;
}) {
  const { toast, confirm } = useToast();
  const [board, setBoard] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const [status, setStatus] = useState(initial.status);
  const [score, setScore] = useState(initial.score);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const requestId = useRef(0);
  const skipSearch = useRef(true);

  useEffect(() => {
    setBoard(initial);
    setQ(initial.q);
    setStatus(initial.status);
    setScore(initial.score);
  }, [initial]);

  async function loadScorecards(next: { q: string; status: string; score: string; page: number }) {
    const id = ++requestId.current;
    setLoading(true);
    const query = scorecardQuery(next);
    window.history.replaceState(null, "", query ? `/roles/${roleId}/scorecards?${query}` : `/roles/${roleId}/scorecards`);
    try {
      const response = await fetch(`/api/roles/${roleId}/scorecards${query ? `?${query}` : ""}`);
      const body = (await response.json().catch(() => null)) as ScorecardPayload | { error?: string } | null;
      if (id !== requestId.current) return;
      if (!response.ok || !body || !("rows" in body)) {
        toast("Could not load scorecards", "error");
        return;
      }
      setBoard(body);
    } catch {
      if (id === requestId.current) toast("Could not load scorecards", "error");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void loadScorecards({ q: q.trim(), status, score, page: 1 });
    }, 280);
    return () => window.clearTimeout(timer);
    // Search debounce only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function removeScorecard(sessionId: string, name: string) {
    const ok = await confirm(`Delete ${name}'s scorecard? The recording and transcript will also be removed.`);
    if (!ok) return;
    setDeletingId(sessionId);
    const response = await fetch(`/api/interviews/${sessionId}`, { method: "DELETE" });
    setDeletingId(null);
    if (!response.ok) {
      toast("Could not delete that scorecard", "error");
      return;
    }
    toast("Scorecard deleted");
    const nextPage = board.rows.length === 1 && board.page > 1 ? board.page - 1 : board.page;
    await loadScorecards({ q: q.trim(), status, score, page: nextPage });
  }

  return (
    <Panel className="relative mt-8 p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search name or email"
          autoComplete="off"
          aria-label="Search scorecards"
          className="h-10 w-full cursor-text rounded-lg border border-border bg-surface px-3 text-[16px] leading-6 text-text hover:border-text/30 sm:min-w-0 sm:flex-1"
        />
        <FilterSelect
          label="Status"
          value={status}
          options={STATUS_OPTIONS}
          className="sm:w-[168px]"
          onChange={(next) => {
            setStatus(next);
            void loadScorecards({ q: q.trim(), status: next, score, page: 1 });
          }}
        />
        <FilterSelect
          label="Score"
          value={score}
          options={SCORE_OPTIONS}
          className="sm:w-[168px]"
          onChange={(next) => {
            setScore(next);
            void loadScorecards({ q: q.trim(), status, score: next, page: 1 });
          }}
        />
      </div>
      {loading ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/80">
          <Spinner className="text-accent" />
        </div>
      ) : null}
      {board.rows.length === 0 ? (
        <p className="mt-6 text-[18px] leading-7 text-secondary">
          {board.q || board.status !== "all" || board.score !== "all"
            ? "No matching scorecards."
            : "No finished screens yet."}
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-border">
          {board.rows.map((row) => (
            <li key={row.sessionId} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
              <div>
                <p className="text-[18px] font-medium leading-7">{row.name}</p>
                <p className="text-[16px] leading-6 text-secondary">
                  {row.email} · {row.outcome}
                  {row.durationSec != null ? ` · ${row.durationSec}s` : ""}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <p className="text-[18px] font-medium tabular-nums leading-7">
                  {row.totalScore != null ? row.totalScore : "—"}
                  <span className="ml-3 text-[16px] font-normal text-secondary">
                    {row.costUsd != null ? `$${row.costUsd.toFixed(4)}` : "Cost unknown"}
                  </span>
                </p>
                <Link
                  href={`/roles/${roleId}/scorecards/${row.sessionId}`}
                  className="inline-flex h-12 cursor-pointer items-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 hover:bg-bg"
                >
                  Open
                </Link>
                <button
                  type="button"
                  disabled={deletingId === row.sessionId}
                  onClick={() => void removeScorecard(row.sessionId, row.name)}
                  className="inline-flex h-12 cursor-pointer items-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingId === row.sessionId ? "Deleting" : "Delete"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-[16px] leading-6 text-secondary">
          {board.filteredCount === 0 ? "0 scorecards" : `${board.from}–${board.to} of ${board.filteredCount}`}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={loading || board.page <= 1}
            className="h-10 px-4 text-[16px]"
            onClick={() => void loadScorecards({ q: q.trim(), status, score, page: board.page - 1 })}
          >
            Previous
          </Button>
          <p className="px-2 text-[16px] tabular-nums leading-6">
            {board.page} / {board.pageCount}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={loading || board.page >= board.pageCount}
            className="h-10 px-4 text-[16px]"
            onClick={() => void loadScorecards({ q: q.trim(), status, score, page: board.page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </Panel>
  );
}
