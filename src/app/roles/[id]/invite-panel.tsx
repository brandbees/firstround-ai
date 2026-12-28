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
};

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
    } | null;
    setPending(false);
    if (!response.ok || !body?.inviteUrl) {
      setError(body?.error ?? "Could not create that invite");
      return;
    }
    setName("");
    setEmail("");
    toast("Invite ready");
    router.refresh();
  }

  return (
    <Panel className="mt-8 p-6 md:p-8">
      <h2 className="text-[24px] font-semibold leading-8">Invite a candidate</h2>
      <p className="mt-2 text-[18px] leading-7 text-secondary">
        Screening is invite only. Each person gets a personal link.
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
              className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0 md:flex-row md:items-center md:justify-between"
            >
              <div>
                <p className="text-[18px] font-medium leading-7">{invite.name}</p>
                <p className="text-[16px] leading-6 text-secondary">{invite.email}</p>
              </div>
              {invite.complete ? (
                <p className="text-[16px] font-medium leading-6 text-secondary">Screening complete</p>
              ) : invite.inviteUrl ? (
                <CopyLink url={invite.inviteUrl} label="Copy invite link" />
              ) : (
                <p className="text-[16px] leading-6 text-secondary">Invite expired</p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}
