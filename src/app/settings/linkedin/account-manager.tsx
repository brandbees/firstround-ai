"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ClientAccount } from "@/lib/linkedin/guards";
import { Panel } from "@/components/ui/panel";

const STATUS_LABELS: Record<string, string> = {
  pending: "Waiting for sign-in",
  running: "Connected",
  disconnected: "Reconnect required",
  errored: "Needs attention",
  partial: "Partially connected",
  degraded: "Degraded",
  removed: "Removed",
  recorded: "Recorded",
  inactive: "Inactive",
};

const PRODUCT_LABELS: Record<string, string> = {
  classic: "Classic",
  sales_navigator: "Sales Navigator",
  recruiter: "Recruiter",
  company: "Company pages",
};

function timeAgo(value: string | null) {
  if (!value) return "never";
  const diffMinutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (diffMinutes < 1) return "just now";
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function statusTone(status: string) {
  if (status === "running") return "text-accent";
  if (status === "disconnected" || status === "errored" || status === "removed") return "text-danger";
  return "text-text";
}

const actionClass =
  "inline-flex h-10 cursor-pointer items-center whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 text-text hover:bg-bg disabled:cursor-not-allowed disabled:opacity-60";

export function AccountManager({ accounts }: { accounts: ClientAccount[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (accounts.length === 0) {
    return (
      <Panel className="p-6">
        <p className="text-[24px] font-semibold leading-8">No LinkedIn accounts connected</p>
        <p className="mt-2 text-[18px] leading-7 text-text">
          Use the connect panel to link a recruiter&apos;s own account.
        </p>
      </Panel>
    );
  }

  async function call(accountId: string, key: string, request: () => Promise<Response>) {
    setBusy(`${accountId}:${key}`);
    setErrors((current) => ({ ...current, [accountId]: "" }));
    try {
      const response = await request();
      const data = (await response.json().catch(() => ({}))) as { error?: string; url?: string };
      if (!response.ok) {
        setErrors((current) => ({ ...current, [accountId]: data.error ?? "Request failed" }));
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
        return;
      }
      router.refresh();
    } catch {
      setErrors((current) => ({ ...current, [accountId]: "Could not reach the server" }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {accounts.map((account) => {
        const paused = Boolean(account.pausedAt);
        const products = Object.entries(account.products);
        return (
          <Panel key={account.id} className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[20px] font-medium leading-7">{account.displayName}</p>
                <p className={`mt-1 text-[16px] font-medium leading-6 ${statusTone(account.status)}`}>
                  {STATUS_LABELS[account.status] ?? account.status}
                  {paused ? " · paused" : ""}
                </p>
              </div>
              <div className="text-right text-[16px] leading-6 text-text">
                <p>Last synced {timeAgo(account.lastSyncedAt)}</p>
                <p>Connected {timeAgo(account.connectedAt)}</p>
              </div>
            </div>

            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-[16px] leading-6 text-text">
              <div className="flex gap-2">
                <dt>Account id</dt>
                <dd className="font-medium">{account.unipileAccountId ?? "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt>Products</dt>
                <dd className="font-medium">
                  {products.length === 0
                    ? "—"
                    : products
                        .map(([key, value]) => `${PRODUCT_LABELS[key] ?? key}: ${STATUS_LABELS[value] ?? value}`)
                        .join(", ")}
                </dd>
              </div>
            </dl>

            {account.isLocked ? (
              <p className="mt-3 text-[16px] leading-6 text-danger">
                Unipile has locked API access for this account (billing). Sync and reconnect will fail until the
                subscription is active.
              </p>
            ) : null}
            {account.lastError ? (
              <p className="mt-3 text-[16px] leading-6 text-danger">{account.lastError}</p>
            ) : null}
            {errors[account.id] ? (
              <p className="mt-3 text-[16px] leading-6 text-danger">{errors[account.id]}</p>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                className={actionClass}
                disabled={busy === `${account.id}:sync` || account.status === "removed"}
                onClick={() =>
                  void call(account.id, "sync", () =>
                    fetch(`/api/linkedin/accounts/${account.id}/sync`, { method: "POST" }),
                  )
                }
              >
                {busy === `${account.id}:sync` ? "Syncing" : "Sync now"}
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={busy === `${account.id}:reconnect` || !account.unipileAccountId}
                onClick={() =>
                  void call(account.id, "reconnect", () =>
                    fetch(`/api/linkedin/accounts/${account.id}/reconnect`, { method: "POST" }),
                  )
                }
              >
                {busy === `${account.id}:reconnect` ? "Opening" : "Reconnect"}
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={busy === `${account.id}:pause` || account.status === "removed"}
                onClick={() =>
                  void call(account.id, "pause", () =>
                    fetch(`/api/linkedin/accounts/${account.id}/pause`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ paused: !paused }),
                    }),
                  )
                }
              >
                {paused ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={busy === `${account.id}:delete`}
                onClick={() => {
                  if (!window.confirm("Disconnect this LinkedIn account from FirstRound?")) return;
                  void call(account.id, "delete", () =>
                    fetch(`/api/linkedin/accounts/${account.id}`, { method: "DELETE" }),
                  );
                }}
              >
                {busy === `${account.id}:delete` ? "Disconnecting" : "Disconnect"}
              </button>
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
