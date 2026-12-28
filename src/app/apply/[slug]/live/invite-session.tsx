"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";

export function InviteSession({
  slug,
  token,
  children,
}: {
  slug: string;
  token: string | null;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(!token);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void fetch(`/api/apply/${slug}/me?t=${encodeURIComponent(token)}`)
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, token]);

  if (!ready) {
    return (
      <div className="flex min-h-40 items-center justify-center text-secondary">
        <Spinner />
      </div>
    );
  }

  return children;
}
