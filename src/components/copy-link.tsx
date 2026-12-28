"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyLink({ url, label = "Copy invite link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);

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

        if (navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(url).catch(fallback);
        } else {
          fallback();
        }

        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Link copied" : label}
    </Button>
  );
}
