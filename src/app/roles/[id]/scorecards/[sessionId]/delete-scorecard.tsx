"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

export function DeleteScorecard({
  sessionId,
  roleId,
  name,
}: {
  sessionId: string;
  roleId: string;
  name: string;
}) {
  const router = useRouter();
  const { toast, confirm } = useToast();
  const [pending, setPending] = useState(false);

  async function remove() {
    const ok = await confirm(`Delete ${name}'s scorecard? The recording and transcript will also be removed.`);
    if (!ok) return;
    setPending(true);
    const response = await fetch(`/api/interviews/${sessionId}`, { method: "DELETE" });
    setPending(false);
    if (!response.ok) {
      toast("Could not delete that scorecard", "error");
      return;
    }
    toast("Scorecard deleted");
    router.push(`/roles/${roleId}/scorecards`);
    router.refresh();
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => void remove()}
      className="inline-flex h-12 cursor-pointer items-center rounded-lg border border-border bg-surface px-5 text-[18px] font-medium leading-7 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? (
        <>
          <Spinner className="mr-2" />
          Deleting
        </>
      ) : (
        "Delete"
      )}
    </button>
  );
}
