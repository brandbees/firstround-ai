"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";

type InviteRow = {
  id: string;
  name: string;
  email: string;
  inviteUrl: string | null;
  complete: boolean;
  expiresLabel: string | null;
  mailLabel: string;
  scheduleLabel: string | null;
};

function mailToast(mailed?: boolean, skipped?: boolean) {
  if (mailed) return "Invite emailed";
  if (skipped) return "Invite ready. Email is not configured.";
  return "Invite ready. Email did not send.";
}

export function InvitePanel({
  roleId,
  invites,
}: {
  roleId: string;
  invites: InviteRow[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function invite() {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/roles/${roleId}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email }),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      inviteUrl?: string;
      mailed?: boolean;
      mailSkipped?: boolean;
    } | null;
    setPending(false);
    if (!response.ok || !body?.inviteUrl) {
      const message = body?.error ?? "Could not create that invite";
      setError(message);
      toast(message, "error");
      return;
    }
    setName("");
    setEmail("");
    toast(mailToast(body.mailed, body.mailSkipped));
    router.refresh();
  }

  async function runAction(candidateId: string, action: "resend" | "revoke" | "regenerate") {
    setBusyId(candidateId);
    const response = await fetch(`/api/roles/${roleId}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidateId, action }),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      mailed?: boolean;
      mailSkipped?: boolean;
    } | null;
    setBusyId(null);
    if (!response.ok) {
      toast(body?.error ?? "Could not update that invite", "error");
      return;
    }
    toast(action === "revoke" ? "Invite revoked" : mailToast(body?.mailed, body?.mailSkipped));
    router.refresh();
  }

  return (
    <Panel className="mt-8 p-6 md:p-8">
      <h2 className="text-[24px] font-semibold leading-8">Invite a candidate</h2>
      <p className="mt-2 text-[18px] leading-7 text-secondary">
        Screening is invite only. Each person gets a personal link that expires in 7 days.
      </p>
      <form
        className="mt-6 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          void invite();
        }}
      >
        <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
          Name
          <Input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
        </label>
        <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
          Email
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <div className="flex items-end">
          <Button type="submit" disabled={pending} className="w-full md:w-auto">
            Create invite
          </Button>
        </div>
      </form>
      {error ? <p className="mt-3 text-[16px] leading-6 text-danger">{error}</p> : null}

      {invites.length > 0 ? (
        <ul className="mt-6 flex flex-col border-t border-border">
          {invites.map((invite) => (
            <li
              key={invite.id}
              className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-[18px] font-medium leading-7">{invite.name}</p>
                  <p className="text-[16px] leading-6 text-secondary">{invite.email}</p>
                  <p className="mt-1 text-[16px] leading-6 text-secondary">
                    {invite.complete
                      ? "Screening complete"
                      : invite.inviteUrl
                        ? `Expires ${invite.expiresLabel}`
                        : "Invite expired or revoked"}
                    {` · ${invite.mailLabel}`}
                    {invite.scheduleLabel ? ` · ${invite.scheduleLabel}` : ""}
                  </p>
                </div>
                {invite.complete ? null : invite.inviteUrl ? (
                  <CopyLink url={invite.inviteUrl} label="Copy invite link" />
                ) : null}
              </div>
              {invite.complete ? null : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busyId === invite.id}
                    className="h-10 px-4 text-[16px]"
                    onClick={() => void runAction(invite.id, invite.inviteUrl ? "resend" : "regenerate")}
                  >
                    {invite.inviteUrl ? "Resend email" : "New invite"}
                  </Button>
                  {invite.inviteUrl ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busyId === invite.id}
                      className="h-10 px-4 text-[16px]"
                      onClick={() => void runAction(invite.id, "revoke")}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}
