"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function CopyLink({ url, label = "Copy invite link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  return (
    <Button
      variant="secondary"
      onClick={() => {
        const fallback = () => {
          const area = document.createElement("textarea");
          area.value = url;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.left = "-9999px";
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          area.remove();
        };

        try {
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(url).catch(fallback);
          } else {
            fallback();
          }
        } catch {
          fallback();
        }

        setCopied(true);
        toast("Invite link copied");
        window.setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Link copied" : label}
    </Button>
  );
}
