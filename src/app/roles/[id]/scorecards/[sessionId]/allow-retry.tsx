"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

export function AllowRetry({ sessionId, name }: { sessionId: string; name: string }) {
  const router = useRouter();
  const { toast, confirm } = useToast();
  const [pending, setPending] = useState(false);

  async function allow() {
    const ok = await confirm(`Allow ${name} to start this screening again?`);
    if (!ok) return;
    setPending(true);
    const response = await fetch(`/api/interviews/${sessionId}/retry`, { method: "POST" });
    setPending(false);
    if (!response.ok) {
      toast("Could not allow another try", "error");
      return;
    }
    toast("Candidate can start again");
    router.refresh();
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => void allow()}
      className="inline-flex h-12 cursor-pointer items-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? (
        <>
          <Spinner className="mr-2" />
          Saving
        </>
      ) : (
        "Allow retry"
      )}
    </button>
  );
}
