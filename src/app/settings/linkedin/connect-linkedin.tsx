"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  enabled: boolean;
  configured: boolean;
};

export function ConnectLinkedIn({ enabled, configured }: Props) {
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/linkedin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error ?? "Could not start the LinkedIn connection");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (!enabled) {
    return (
      <p className="text-[16px] leading-6 text-text">
        The LinkedIn integration is switched off on this environment.
      </p>
    );
  }

  if (!configured) {
    return (
      <p className="text-[16px] leading-6 text-text">
        Unipile is not configured on the server yet. Add the API key and webhook secret, then reload this page.
      </p>
    );
  }

  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-[16px] leading-6 text-text">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          disabled={pending}
          className="mt-1.5 h-5 w-5 cursor-pointer"
        />
        <span>
          I understand FirstRound connects my LinkedIn account through a third-party integration that LinkedIn does not
          authorise, and that LinkedIn may restrict my account.
        </span>
      </label>

      {error ? <p className="mt-4 text-[16px] leading-6 text-danger">{error}</p> : null}

      <div className="mt-6">
        <Button type="button" disabled={!consent || pending} onClick={() => void connect()} className="w-full">
          {pending ? "Opening Unipile" : "Connect LinkedIn"}
        </Button>
      </div>

      <p className="mt-4 text-[16px] leading-6 text-text">
        You will sign in on Unipile&apos;s own page. FirstRound never sees your LinkedIn password.
      </p>
    </div>
  );
}
