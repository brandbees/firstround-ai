import { NextResponse } from "next/server";
import { z } from "zod";
import { candidateReady, loadApplySessionCandidate } from "@/lib/apply-access";
import { encodeInviteToken, inviteUrl } from "@/lib/invite";
import { sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  scheduledAt: z.string().min(8),
  timezone: z.string().trim().min(1).max(80),
});

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const loaded = await loadApplySessionCandidate(slug);
  if (!loaded?.candidate) {
    return NextResponse.json({ error: "Start with your name and consent first" }, { status: 401 });
  }
  if (!candidateReady(loaded.candidate)) {
    return NextResponse.json({ error: "Upload your PDF before booking a time" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Choose a date, time, and timezone" }, { status: 400 });
  }

  const scheduledAt = new Date(parsed.data.scheduledAt);
  if (Number.isNaN(scheduledAt.getTime())) {
    return NextResponse.json({ error: "Choose a valid date and time" }, { status: 400 });
  }
  const now = Date.now();
  if (scheduledAt.getTime() < now + 5 * 60 * 1000) {
    return NextResponse.json({ error: "Pick a time at least 5 minutes from now" }, { status: 400 });
  }
  if (scheduledAt.getTime() > now + 14 * 24 * 60 * 60 * 1000) {
    return NextResponse.json({ error: "Pick a time within the next 14 days" }, { status: 400 });
  }

  const existing = loaded.candidate.schedules[0];
  const schedule = existing
    ? await prisma.interviewSchedule.update({
        where: { id: existing.id },
        data: {
          scheduledAt,
          timezone: parsed.data.timezone,
          reminderSent: false,
          status: "scheduled",
        },
      })
    : await prisma.interviewSchedule.create({
        data: {
          candidateId: loaded.candidate.id,
          scheduledAt,
          timezone: parsed.data.timezone,
        },
      });

  const when = scheduledAt.toLocaleString("en-GB", {
    timeZone: parsed.data.timezone,
    dateStyle: "medium",
    timeStyle: "short",
  });

  const token = encodeInviteToken({
    id: loaded.candidate.id,
    inviteNonce: loaded.candidate.inviteNonce,
    inviteExpiresAt: loaded.candidate.inviteExpiresAt,
    role: { slug },
  });
  await sendMail({
    to: loaded.candidate.email,
    subject: `Booked: ${loaded.role.title} screening call`,
    text: [
      `Hello ${loaded.candidate.name},`,
      "",
      `Your FirstRound AI screening call for ${loaded.role.title} is booked for ${when} (${parsed.data.timezone}).`,
      token
        ? `Open this link at that time: ${inviteUrl(slug, token)}`
        : "Open the invite link from your email when you are ready.",
      "",
      "You can also start earlier from the same link if you are ready.",
    ].join("\n"),
  });

  return NextResponse.json({
    ok: true,
    schedule: {
      scheduledAt: schedule.scheduledAt.toISOString(),
      timezone: schedule.timezone,
    },
  });
}
