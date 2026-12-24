"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { Table, Td, Th, THead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import type { DeskPayload } from "@/lib/desk-query";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "draft", label: "Draft" },
  { value: "closed", label: "Closed" },
];

const MODE_OPTIONS = [
  { value: "all", label: "All work modes" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "Onsite" },
];

function statusLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function deskQuery(filters: { q: string; status: string; mode: string; page: number }) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.mode !== "all") params.set("mode", filters.mode);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function DeskBoard({ initial }: { initial: DeskPayload }) {
  const { toast, confirm } = useToast();
  const [data, setData] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const [status, setStatus] = useState(initial.status);
  const [mode, setMode] = useState(initial.mode);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const requestId = useRef(0);
  const skipSearch = useRef(true);

  const stats = useMemo(
    () => [
      { label: "Open roles", value: data.stats.open },
      { label: "Drafts", value: data.stats.draft },
      { label: "Candidates", value: data.stats.candidates },
      { label: "Screens finished", value: data.stats.finished },
    ],
    [data.stats],
  );

  async function load(next: { q: string; status: string; mode: string; page: number }) {
    const id = ++requestId.current;
    setLoading(true);
    const query = deskQuery(next);
    window.history.replaceState(null, "", query ? `/?${query}` : "/");
    try {
      const response = await fetch(`/api/roles?${query}`);
      const body = (await response.json().catch(() => null)) as DeskPayload | { error?: string } | null;
      if (id !== requestId.current) return;
      if (!response.ok || !body || !("roles" in body)) {
        toast("Could not load roles", "error");
        return;
      }
      setData(body);
    } catch {
      if (id === requestId.current) toast("Could not load roles", "error");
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
      void load({ q: q.trim(), status, mode, page: 1 });
    }, 280);
    return () => window.clearTimeout(timer);
    // Search debounce only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  async function removeRole(id: string, title: string) {
    const ok = await confirm(`Delete ${title}? Candidates and recordings for this role will also be removed.`);
    if (!ok) return;
    setDeletingId(id);
    const response = await fetch(`/api/roles/${id}`, { method: "DELETE" });
    setDeletingId(null);
    if (!response.ok) {
      toast("Could not delete that role", "error");
      return;
    }
    toast("Role deleted");
    const nextPage = data.roles.length === 1 && data.page > 1 ? data.page - 1 : data.page;
    await load({ q: q.trim(), status, mode, page: nextPage });
  }

  const filtered = Boolean(data.q || data.status !== "all" || data.mode !== "all");

  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Panel key={stat.label} className="p-5">
            <p className="text-[16px] font-medium leading-6 text-secondary">{stat.label}</p>
            <p className="mt-2 text-[36px] font-semibold leading-10 tabular-nums">{stat.value}</p>
          </Panel>
        ))}
      </div>

      {data.stats.closed > 0 ? (
        <p className="mt-4 text-[16px] leading-6 text-secondary">{data.stats.closed} closed</p>
      ) : null}

      <div className="relative mt-6">
        <Panel>
          <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:items-center">
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search roles"
              autoComplete="off"
              aria-label="Search roles"
              className="h-10 w-full cursor-text rounded-lg border border-border bg-surface px-3 text-[16px] leading-6 text-text hover:border-text/30 sm:min-w-0 sm:flex-1"
            />
            <FilterSelect
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              className="sm:w-[168px]"
              onChange={(next) => {
                setStatus(next);
                void load({ q: q.trim(), status: next, mode, page: 1 });
              }}
            />
            <FilterSelect
              label="Work mode"
              value={mode}
              options={MODE_OPTIONS}
              className="sm:w-[188px]"
              onChange={(next) => {
                setMode(next);
                void load({ q: q.trim(), status, mode: next, page: 1 });
              }}
            />
          </div>
          {loading ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-surface/80">
              <Spinner className="text-accent" />
            </div>
          ) : null}
          <Table>
            <THead>
              <tr>
                <Th className="w-[36%] md:w-[30%]">Role</Th>
                <Th className="hidden w-[22%] md:table-cell">Location</Th>
                <Th className="w-[16%] md:w-[12%]">Status</Th>
                <Th align="right" className="hidden w-[12%] md:table-cell">
                  Candidates
                </Th>
                <Th className="hidden w-[12%] lg:table-cell">Updated</Th>
                <Th align="right" className="w-[18%] md:w-[12%]">
                  Delete
                </Th>
              </tr>
            </THead>
            <tbody>
              {data.roles.length === 0 ? (
                <tr>
                  <Td colSpan={6} className="py-8">
                    <p className="text-[24px] font-semibold leading-8">
                      {filtered ? "No matching roles" : "No roles yet"}
                    </p>
                    <p className="mt-2 text-[18px] leading-7 text-text">
                      {filtered
                        ? "Clear search or filters to see the rest of the desk."
                        : "Create a role from a JD. Each role keeps its own questions and scoring."}
                    </p>
                  </Td>
                </tr>
              ) : (
                data.roles.map((role) => (
                  <tr key={role.id} className="h-16 border-t border-border hover:bg-bg">
                    <Td>
                      <Link href={`/roles/${role.id}`} className="font-medium hover:text-accent">
                        {role.title}
                      </Link>
                      <p className="text-[16px] font-medium leading-6 text-text md:hidden">
                        {role.workMode} · {role.location} · {role.candidates} candidates
                      </p>
                    </Td>
                    <Td className="hidden md:table-cell">
                      {role.workMode} · {role.location}
                    </Td>
                    <Td>{statusLabel(role.status)}</Td>
                    <Td align="right" className="hidden md:table-cell">
                      {role.candidates}
                    </Td>
                    <Td className="hidden lg:table-cell">{role.updatedLabel}</Td>
                    <Td align="right">
                      <button
                        type="button"
                        disabled={deletingId === role.id}
                        onClick={() => void removeRole(role.id, role.title)}
                        className="cursor-pointer text-[16px] font-medium leading-6 text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === role.id ? "Deleting" : "Delete"}
                      </button>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
            <p className="text-[16px] leading-6 text-secondary">
              {data.filteredCount === 0 ? "0 roles" : `${data.from}–${data.to} of ${data.filteredCount}`}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={loading || data.page <= 1}
                className="h-10 px-4 text-[16px]"
                onClick={() => void load({ q: q.trim(), status, mode, page: data.page - 1 })}
              >
                Previous
              </Button>
              <p className="px-2 text-[16px] tabular-nums leading-6">
                {data.page} / {data.pageCount}
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={loading || data.page >= data.pageCount}
                className="h-10 px-4 text-[16px]"
                onClick={() => void load({ q: q.trim(), status, mode, page: data.page + 1 })}
              >
                Next
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
