import { prisma } from "@/lib/prisma";
import { encodeInviteToken, inviteUrl } from "@/lib/invite";
import { sendMail } from "@/lib/mail";

const WINDOW_MS = 60 * 60 * 1000;

export async function sendDueReminders(candidateId?: string) {
  const now = new Date();
  const until = new Date(now.getTime() + WINDOW_MS);
  const rows = await prisma.interviewSchedule.findMany({
    where: {
      reminderSent: false,
      status: "scheduled",
      scheduledAt: { gte: now, lte: until },
      ...(candidateId ? { candidateId } : {}),
    },
    include: {
      candidate: { include: { role: true } },
    },
    take: 50,
  });

  let sent = 0;
  for (const row of rows) {
    const when = row.scheduledAt.toLocaleString("en-GB", {
      timeZone: row.timezone || "UTC",
      dateStyle: "medium",
      timeStyle: "short",
    });
    const token = encodeInviteToken({
      id: row.candidate.id,
      inviteNonce: row.candidate.inviteNonce,
      inviteExpiresAt: row.candidate.inviteExpiresAt,
      role: { slug: row.candidate.role.slug },
    });
    if (!token) continue;
    const mailed = await sendMail({
      to: row.candidate.email,
      subject: `Reminder: ${row.candidate.role.title} screening call`,
      text: [
        `Hello ${row.candidate.name},`,
        "",
        `This is a reminder that your FirstRound AI screening call for ${row.candidate.role.title} is booked for ${when} (${row.timezone}).`,
        `Open this link when you are ready: ${inviteUrl(row.candidate.role.slug, token)}`,
        "",
        "The call needs a quiet room and a working microphone.",
      ].join("\n"),
    });
    if (!mailed.ok) continue;
    await prisma.interviewSchedule.update({
      where: { id: row.id },
      data: { reminderSent: true },
    });
    sent += 1;
  }

  return { checked: rows.length, sent };
}
