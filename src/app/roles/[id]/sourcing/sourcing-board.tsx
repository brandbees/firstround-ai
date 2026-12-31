"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Panel } from "@/components/ui/panel";
import { Table, Td, Th, THead } from "@/components/ui/table";

type Candidate = {
  id: string;
  name: string;
  headline: string | null;
  location: string | null;
  profileUrl: string;
  fitScore: number | null;
  fitSummary: string | null;
  status: string;
  hasProfile: boolean;
};

type Run = {
  id: string;
  keywords: string;
  hasMore: boolean;
  pagesFetched: number;
  resultCount: number;
  status: string;
  errorCode: string | null;
} | null;

type Props = {
  roleId: string;
  roleTitle: string;
  defaultKeywords: string;
  accounts: { id: string; displayName: string }[];
  candidates: Candidate[];
  maskedCount: number;
  pausedNotice: string | null;
  run: Run;
  searchEnabled: boolean;
  configured: boolean;
};

const btn =
  "inline-flex h-10 cursor-pointer items-center whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 text-text hover:bg-bg disabled:cursor-not-allowed disabled:opacity-60";
const primary =
  "inline-flex h-10 cursor-pointer items-center whitespace-nowrap rounded-lg bg-accent px-4 text-[16px] font-medium leading-6 text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60";

export function SourcingBoard({
  roleId,
  candidates,
  maskedCount,
  pausedNotice,
  run,
  accounts,
  defaultKeywords,
  searchEnabled,
  configured,
}: Props) {
  const router = useRouter();
  const [keywords, setKeywords] = useState(defaultKeywords);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [distances, setDistances] = useState<number[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggleDistance(value: number) {
    setDistances((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  }

  async function call(key: string, request: () => Promise<Response>) {
    setBusy(key);
    setError(null);
    try {
      const response = await request();
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Request failed");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy(null);
    }
  }

  function runSearch() {
    void call("search", () =>
      fetch("/api/linkedin/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleId,
          accountId,
          keywords,
          ...(distances.length ? { networkDistance: distances } : {}),
        }),
      }),
    );
  }

  function loadMore() {
    if (run) void call("more", () => fetch(`/api/linkedin/search/${run.id}/next`, { method: "POST" }));
  }

  // Profile reads are the risky call for LinkedIn, so names are resolved only
  // when the recruiter asks, a few at a time.
  function loadNames() {
    void call("names", () =>
      fetch("/api/linkedin/candidates/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId, limit: Math.min(maskedCount, 5) }),
      }),
    );
  }

  const canSearch = searchEnabled && configured && accounts.length > 0 && keywords.trim().length >= 2;

  return (
    <div className="flex flex-col gap-6">
      <Panel className="p-6">
        <h2 className="text-[20px] font-medium leading-7">Find candidates</h2>

        {!configured ? (
          <p className="mt-2 text-[16px] leading-6 text-danger">Unipile is not configured on the server.</p>
        ) : null}
        {pausedNotice ? (
          <p className="mt-2 text-[16px] leading-6 text-danger">{pausedNotice}</p>
        ) : null}
        {accounts.length === 0 ? (
          <p className="mt-2 text-[16px] leading-6 text-text">
            Connect a running LinkedIn account first (Settings → LinkedIn).
          </p>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
            Keywords
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              disabled={!canSearch || busy !== null}
              maxLength={200}
              className="h-12 w-full rounded-lg border border-border bg-surface px-4 text-[18px] leading-7 text-text"
            />
          </label>

          <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
            Account
            <select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              disabled={!canSearch || busy !== null}
              className="h-12 w-full cursor-pointer rounded-lg border border-border bg-surface px-3 text-[16px] leading-6 text-text"
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.displayName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="mt-4">
          <legend className="text-[16px] font-medium leading-6">Connection degree (optional)</legend>
          <div className="mt-2 flex flex-wrap gap-6 text-[16px] leading-6">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={distances.includes(2)}
                onChange={() => toggleDistance(2)}
                disabled={!canSearch || busy !== null}
                className="h-5 w-5 cursor-pointer"
              />
              2nd degree
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={distances.includes(3)}
                onChange={() => toggleDistance(3)}
                disabled={!canSearch || busy !== null}
                className="h-5 w-5 cursor-pointer"
              />
              3rd degree and beyond
            </label>
          </div>
        </fieldset>

        {error ? <p className="mt-4 text-[16px] leading-6 text-danger">{error}</p> : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className={primary} disabled={!canSearch || busy !== null} onClick={runSearch}>
            {busy === "search" ? "Searching" : "Search LinkedIn"}
          </button>
          {maskedCount > 0 ? (
            <button type="button" className={btn} disabled={busy !== null} onClick={loadNames}>
              {busy === "names" ? "Resolving names" : `Load names (${maskedCount})`}
            </button>
          ) : null}
          <p className="text-[16px] leading-6 text-text">Classic search returns up to 10 people per page.</p>
        </div>
      </Panel>
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[24px] font-semibold leading-8">Sourced candidates</h2>
          {run ? (
            <div className="flex flex-wrap items-center gap-3 text-[16px] leading-6 text-text">
              <span>
                “{run.keywords}” · {run.resultCount} found · {run.pagesFetched} page
                {run.pagesFetched === 1 ? "" : "s"}
              </span>
              {run.hasMore ? (
                <button type="button" className={btn} disabled={busy !== null} onClick={loadMore}>
                  {busy === "more" ? "Loading" : "Load more"}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {error ? <p className="mb-3 text-[16px] leading-6 text-danger">{error}</p> : null}

        <Panel>
          <Table>
            <THead>
              <tr>
                <Th className="w-[40%]">Candidate</Th>
                <Th align="right" className="w-[12%]">
                  Fit
                </Th>
                <Th className="hidden w-[14%] md:table-cell">Status</Th>
                <Th className="w-[34%]">Actions</Th>
              </tr>
            </THead>
            <tbody>
              {candidates.length === 0 ? (
                <tr>
                  <Td colSpan={4} className="py-8">
                    <p className="text-[24px] font-semibold leading-8">No sourced candidates yet</p>
                    <p className="mt-2 text-[18px] leading-7 text-text">
                      {run && run.resultCount === 0
                        ? "The last search returned nobody. Uncheck the connection-degree filter and try shorter keywords (for example “Full-Stack Developer”)."
                        : "Run a search above to pull people for this role."}
                    </p>
                  </Td>
                </tr>
              ) : (
                candidates.map((candidate) => (
                  <tr key={candidate.id} className="border-t border-border align-top hover:bg-bg">
                    <Td>
                      <p className="font-medium">{candidate.name}</p>
                      {candidate.headline ? (
                        <p className="text-[16px] leading-6 text-text">{candidate.headline}</p>
                      ) : null}
                      {candidate.location ? (
                        <p className="text-[16px] leading-6 text-text">{candidate.location}</p>
                      ) : null}
                      {candidate.fitSummary ? (
                        <p className="mt-2 text-[16px] leading-6 text-text">{candidate.fitSummary}</p>
                      ) : null}
                    </Td>
                    <Td align="right">{candidate.fitScore ?? "—"}</Td>
                    <Td className="hidden md:table-cell">{candidate.status}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={btn}
                          disabled={busy !== null}
                          onClick={() =>
                            void call(`fit:${candidate.id}`, () =>
                              fetch(`/api/linkedin/candidates/${candidate.id}/fit`, { method: "POST" }),
                            )
                          }
                        >
                          {busy === `fit:${candidate.id}` ? "Scoring" : candidate.fitScore === null ? "Score" : "Re-score"}
                        </button>
                        <button
                          type="button"
                          className={btn}
                          disabled={busy !== null || candidate.status === "kept"}
                          onClick={() =>
                            void call(`kept:${candidate.id}`, () =>
                              fetch(`/api/linkedin/candidates/${candidate.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: "kept" }),
                              }),
                            )
                          }
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          className={btn}
                          disabled={busy !== null || candidate.status === "rejected"}
                          onClick={() =>
                            void call(`rejected:${candidate.id}`, () =>
                              fetch(`/api/linkedin/candidates/${candidate.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: "rejected" }),
                              }),
                            )
                          }
                        >
                          Reject
                        </button>
                        <a
                          href={candidate.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={btn}
                        >
                          Open profile
                        </a>
                      </div>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Panel>
      </section>
    </div>
  );
}
