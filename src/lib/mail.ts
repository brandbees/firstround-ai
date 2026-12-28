type MailInput = {
  to: string;
  subject: string;
  text: string;
};

export async function sendMail(input: MailInput) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.info("[mail] skipped; RESEND_API_KEY is not set", {
      to: input.to,
      subject: input.subject,
    });
    return { ok: false, skipped: true as const };
  }

  const from = process.env.RESEND_FROM?.trim() || "FirstRound AI <beth.t@example.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[mail] send failed", response.status, detail.slice(0, 240));
    return { ok: false, skipped: false as const };
  }

  return { ok: true, skipped: false as const };
}

export function applyUrl(slug: string) {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/apply/${slug}`;
}

export function applyInviteUrl(slug: string, token: string) {
  return `${applyUrl(slug)}?t=${encodeURIComponent(token)}`;
}
