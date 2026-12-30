"use client";

import { Pause, Play, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { compareHiringRank, type ShortlistRow } from "@/lib/shortlist-rank";

type SortKey = "score" | "name" | "ended";

const SORT_OPTIONS = [
  { value: "score", label: "Score" },
  { value: "name", label: "Name" },
  { value: "ended", label: "Finished" },
];

function compareRows(left: ShortlistRow, right: ShortlistRow, sort: SortKey) {
  if (sort === "name") return left.name.localeCompare(right.name);
  if (sort === "ended") return (right.endedAt ?? "").localeCompare(left.endedAt ?? "");
  return compareHiringRank(left, right);
}

function scoreRanks(rows: ShortlistRow[]) {
  const ordered = [...rows].sort(compareHiringRank);
  return new Map(ordered.map((row, index) => [row.sessionId, index + 1]));
}

function jumpHref(roleId: string, row: ShortlistRow) {
  return row.quote
    ? `/roles/${roleId}/scorecards/${row.sessionId}?tab=transcript&jump=${encodeURIComponent(row.quote)}`
    : `/roles/${roleId}/scorecards/${row.sessionId}`;
}

function ScoreBadge({ score }: { score: number | null }) {
  return (
    <span className="inline-flex h-8 min-w-10 items-center justify-center rounded-md border border-border bg-bg px-2 text-[16px] font-medium tabular-nums leading-6 text-text">
      {score ?? "—"}
    </span>
  );
}

function FlagCell({ flags, onOpen }: { flags: string[]; onOpen: () => void }) {
  if (flags.length === 0) {
    return <span className="text-[16px] leading-6 text-secondary">—</span>;
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex max-w-full cursor-pointer items-baseline gap-1 text-left text-[16px] leading-6 text-danger hover:underline"
    >
      <span className="min-w-0 truncate">{flags[0]}</span>
      {flags.length > 1 ? <span className="shrink-0 text-secondary">+{flags.length - 1}</span> : null}
    </button>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-text/30 p-4 sm:items-center">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-pointer" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortlist-modal-title"
        className="relative z-10 w-full max-w-[560px] rounded-xl border border-border bg-surface p-5 shadow-[0_8px_20px_rgba(26,25,22,0.08)]"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="shortlist-modal-title" className="text-[20px] font-semibold leading-7">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface hover:bg-bg"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function ShortlistBoard({
  roleId,
  rows,
  reviewRows = [],
}: {
  roleId: string;
  rows: ShortlistRow[];
  reviewRows?: ShortlistRow[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [sort, setSort] = useState<SortKey>("score");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [flagRow, setFlagRow] = useState<ShortlistRow | null>(null);
  const [highlightRow, setHighlightRow] = useState<ShortlistRow | null>(null);
  const [reviewRow, setReviewRow] = useState<ShortlistRow | null>(null);
  const [reviewRank, setReviewRank] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewPending, setReviewPending] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopAtRef = useRef(0);
  const ranked = useMemo(() => [...rows].sort((a, b) => compareRows(a, b, sort)), [rows, sort]);
  const ranks = useMemo(() => scoreRanks(rows), [rows]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (audio.currentTime >= stopAtRef.current) {
        audio.pause();
        setPlayingId(null);
      }
    };
    const onEnded = () => setPlayingId(null);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  function stopPlayback() {
    audioRef.current?.pause();
    setPlayingId(null);
  }

  function closeHighlight() {
    stopPlayback();
    setHighlightRow(null);
  }

  function openReview(row: ShortlistRow) {
    setReviewRow(row);
    setReviewRank(row.managerRank != null ? String(row.managerRank) : "");
    setReviewNote(row.managerNote);
  }

  async function saveReview() {
    if (!reviewRow) return;
    const trimmed = reviewRank.trim();
    const parsedRank = trimmed ? Number(trimmed) : null;
    if (trimmed && (parsedRank == null || !Number.isInteger(parsedRank) || parsedRank < 1 || parsedRank > 99)) {
      toast("Enter a rank from 1 to 99, or leave it blank", "error");
      return;
    }
    const managerRank = parsedRank;
    setReviewPending(true);
    const response = await fetch(`/api/interviews/${reviewRow.sessionId}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ managerRank, managerNote: reviewNote }),
    });
    setReviewPending(false);
    if (!response.ok) {
      toast("Could not save review", "error");
      return;
    }
    toast("Review saved");
    setReviewRow(null);
    router.refresh();
  }

  async function toggleHighlight(row: ShortlistRow) {
    const audio = audioRef.current;
    if (!audio || !row.hasAudio) return;
    if (playingId === row.sessionId) {
      stopPlayback();
      return;
    }

    const src = `/api/interviews/${row.sessionId}/audio`;
    stopAtRef.current = row.highlightEndSec;
    try {
      if (audio.getAttribute("src") !== src) {
        audio.setAttribute("src", src);
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => {
            cleanup();
            reject(new Error("timeout"));
          }, 8000);
          const done = () => {
            cleanup();
            resolve();
          };
          const fail = () => {
            cleanup();
            reject(new Error("audio"));
          };
          const cleanup = () => {
            window.clearTimeout(timer);
            audio.removeEventListener("loadedmetadata", done);
            audio.removeEventListener("error", fail);
          };
          audio.addEventListener("loadedmetadata", done);
          audio.addEventListener("error", fail);
          audio.load();
        });
      }
      audio.currentTime = row.highlightStartSec;
      await audio.play();
      setPlayingId(row.sessionId);
    } catch {
      setPlayingId(null);
    }
  }

  return (
    <Panel className="mt-8 overflow-hidden">
      <audio ref={audioRef} preload="none" className="hidden" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
        <p className="text-[16px] leading-6 text-secondary">
          {rows.length === 0 ? "0 finished screens" : `${rows.length} finished screen${rows.length === 1 ? "" : "s"}`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[16px] leading-6 text-secondary">Sort by</span>
            <FilterSelect
              label="Sort by"
              value={sort}
              options={SORT_OPTIONS}
              className="w-[140px]"
              onChange={(value) => {
                if (value === "score" || value === "name" || value === "ended") setSort(value);
              }}
            />
          </div>
          <Button href={`/roles/${roleId}/export.csv`} variant="secondary" className="h-10 px-4 text-[16px]">
            Export CSV
          </Button>
        </div>
      </div>

      {ranked.length === 0 ? (
        <p className="px-4 py-8 text-[18px] leading-7 text-secondary md:px-5">No finished screens yet.</p>
      ) : (
        <>
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left">
              <colgroup>
                <col className="w-[64px]" />
                <col className="w-[24%]" />
                <col className="w-[88px]" />
                <col className="w-[28%]" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th className="h-12 border-b border-border px-4 text-[16px] font-medium leading-6">Rank</th>
                  <th className="h-12 border-b border-border px-4 text-[16px] font-medium leading-6">Candidate</th>
                  <th className="h-12 border-b border-border px-4 text-right text-[16px] font-medium leading-6">Score</th>
                  <th className="h-12 border-b border-border px-4 text-[16px] font-medium leading-6">Red flags</th>
                  <th className="h-12 border-b border-border px-4 text-[16px] font-medium leading-6">Highlight</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((row) => (
                  <tr key={row.sessionId} className="border-t border-border hover:bg-bg">
                    <td className="px-4 py-3 text-[16px] tabular-nums leading-6 text-secondary">{ranks.get(row.sessionId)}</td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/roles/${roleId}/scorecards/${row.sessionId}`}
                        className="block truncate text-[16px] font-medium leading-6 hover:text-accent"
                      >
                        {row.name}
                      </Link>
                      <p className="truncate text-[14px] leading-5 text-secondary">{row.email}</p>
                      {row.managerNote ? (
                        <p className="truncate text-[14px] leading-5 text-secondary">{row.managerNote}</p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openReview(row)}
                        className="mt-1 cursor-pointer text-[14px] font-medium leading-5 text-accent hover:underline"
                      >
                        Review
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ScoreBadge score={row.totalScore} />
                    </td>
                    <td className="px-4 py-3">
                      <FlagCell flags={row.redFlags} onOpen={() => setFlagRow(row)} />
                    </td>
                    <td className="px-4 py-3">
                      {row.quote ? (
                        <button
                          type="button"
                          onClick={() => setHighlightRow(row)}
                          className="block w-full cursor-pointer truncate text-left text-[16px] leading-6 hover:text-accent"
                        >
                          “{row.quote}”
                        </button>
                      ) : (
                        <span className="text-[16px] leading-6 text-secondary">No highlight</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ol className="divide-y divide-border md:hidden">
            {ranked.map((row) => (
              <li key={row.sessionId} className="px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/roles/${roleId}/scorecards/${row.sessionId}`}
                      className="block truncate text-[16px] font-medium leading-6 hover:text-accent"
                    >
                      <span className="mr-2 tabular-nums text-secondary">{ranks.get(row.sessionId)}</span>
                      {row.name}
                    </Link>
                    <p className="truncate text-[14px] leading-5 text-secondary">{row.email}</p>
                    {row.managerNote ? (
                      <p className="mt-1 text-[14px] leading-5 text-secondary">{row.managerNote}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openReview(row)}
                      className="mt-1 cursor-pointer text-[14px] font-medium leading-5 text-accent hover:underline"
                    >
                      Review
                    </button>
                  </div>
                  <ScoreBadge score={row.totalScore} />
                </div>
                <div className="mt-2">
                  <FlagCell flags={row.redFlags} onOpen={() => setFlagRow(row)} />
                </div>
                <div className="mt-3">
                  {row.quote ? (
                    <button
                      type="button"
                      onClick={() => setHighlightRow(row)}
                      className="block w-full cursor-pointer truncate text-left text-[16px] leading-6 hover:text-accent"
                    >
                      “{row.quote}”
                    </button>
                  ) : (
                    <span className="text-[16px] leading-6 text-secondary">No highlight</span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {reviewRows.length > 0 ? (
        <div className="border-t border-border px-4 py-5 md:px-5">
          <h2 className="text-[18px] font-semibold leading-7">Needs review</h2>
          <p className="mt-1 text-[16px] leading-6 text-secondary">
            These calls are not ranked. Open a scorecard to allow another try if the candidate should continue.
          </p>
          <ul className="mt-4 divide-y divide-border">
            {reviewRows.map((row) => (
              <li key={row.sessionId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link
                    href={`/roles/${roleId}/scorecards/${row.sessionId}`}
                    className="text-[16px] font-medium leading-6 hover:text-accent"
                  >
                    {row.name}
                  </Link>
                  <p className="text-[14px] leading-5 text-secondary">
                    {row.email} · {row.outcome}
                  </p>
                </div>
                <Link
                  href={`/roles/${roleId}/scorecards/${row.sessionId}`}
                  className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 hover:bg-bg"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {flagRow ? (
        <Modal title={`${flagRow.name} red flags`} onClose={() => setFlagRow(null)}>
          <ul className="flex flex-col gap-3">
            {flagRow.redFlags.map((flag) => (
              <li key={flag} className="text-[16px] leading-6 text-text">
                {flag}
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}

      {reviewRow ? (
        <Modal title={`${reviewRow.name} review`} onClose={() => setReviewRow(null)}>
          <p className="text-[16px] leading-6 text-secondary">
            AI score stays as it is. Your rank and note decide the shortlist order.
          </p>
          <label className="mt-4 flex flex-col gap-2 text-[16px] font-medium leading-6">
            Rank
            <Input
              inputMode="numeric"
              value={reviewRank}
              onChange={(event) => setReviewRank(event.target.value)}
              placeholder="Leave blank to use the AI score"
            />
          </label>
          <label className="mt-4 flex flex-col gap-2 text-[16px] font-medium leading-6">
            Note
            <Textarea
              value={reviewNote}
              onChange={(event) => setReviewNote(event.target.value)}
              maxLength={400}
            />
          </label>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button disabled={reviewPending} onClick={() => void saveReview()}>
              {reviewPending ? "Saving" : "Save review"}
            </Button>
            <Button variant="secondary" disabled={reviewPending} onClick={() => setReviewRow(null)}>
              Cancel
            </Button>
          </div>
        </Modal>
      ) : null}

      {highlightRow ? (
        <Modal title={`${highlightRow.name} highlight`} onClose={closeHighlight}>
          <p className="text-[16px] leading-6 text-text">“{highlightRow.quote}”</p>
          <div className="mt-5 border-t border-border pt-4">
            {highlightRow.hasAudio ? (
              <button
                type="button"
                onClick={() => void toggleHighlight(highlightRow)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 hover:bg-bg"
              >
                {playingId === highlightRow.sessionId ? (
                  <Pause className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={1.75} />
                )}
                {playingId === highlightRow.sessionId ? "Pause highlight" : "Play highlight"}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-[16px] leading-6 text-secondary">No recording</p>
                <Link
                  href={jumpHref(roleId, highlightRow)}
                  className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 hover:bg-bg"
                >
                  Open transcript
                </Link>
              </div>
            )}
          </div>
        </Modal>
      ) : null}
    </Panel>
  );
}
