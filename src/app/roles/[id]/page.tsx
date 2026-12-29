import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { interviewCapSeconds, plannedCallSeconds } from "@/lib/cap";
import { normalizeInterviewMinutes } from "@/lib/interview-plan";
import { encodeInviteToken, inviteIsActive, inviteUrl } from "@/lib/invite";
import { prisma } from "@/lib/prisma";
import { candidateSpoke } from "@/lib/score";
import {
  asStringList,
  experienceSignalsFrom,
  hasInterviewPack,
  interviewScriptFrom,
  jdFrom,
  rubricCategoriesFrom,
} from "@/lib/role-view";
import { RoleEditor } from "./role-editor";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function RolePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  const { id } = await params;
  const raw = await searchParams;
  const role = await prisma.role.findUnique({
    where: { id },
    include: { idealProfile: true, compBenchmark: true },
  });

  if (!role || !session?.user?.id || role.ownerId !== session.user.id) {
    notFound();
  }

  const script = interviewScriptFrom(role.idealProfile?.interviewScriptJson);
  const jd = jdFrom(role.idealProfile?.jdJson);
  const candidates = await prisma.candidate.findMany({
    where: { roleId: role.id, source: { not: "poc" } },
    orderBy: { createdAt: "desc" },
    include: {
      sessions: {
        where: { status: { in: ["completed", "expired"] } },
        select: { id: true, transcriptJson: true },
      },
      schedules: { orderBy: { scheduledAt: "desc" }, take: 1 },
    },
  });
  const invites = candidates.map((candidate) => {
    const token =
      inviteIsActive(candidate) && candidate.inviteNonce
        ? encodeInviteToken({
            id: candidate.id,
            inviteNonce: candidate.inviteNonce,
            inviteExpiresAt: candidate.inviteExpiresAt,
            role: { slug: role.slug },
          })
        : null;
    const schedule = candidate.schedules[0] ?? null;
    return {
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
      inviteUrl: token ? inviteUrl(role.slug, token) : null,
      complete: candidate.sessions.some((session) => candidateSpoke(session.transcriptJson)),
      expiresLabel: candidate.inviteExpiresAt
        ? candidate.inviteExpiresAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          })
        : null,
      mailLabel:
        candidate.inviteMailSent === true
          ? "Email sent"
          : candidate.inviteMailSent === false
            ? "Email not sent"
            : "Email status unknown",
      scheduleLabel: schedule
        ? `Booked ${schedule.scheduledAt.toLocaleString("en-GB", {
            timeZone: schedule.timezone || "UTC",
            dateStyle: "medium",
            timeStyle: "short",
          })} (${schedule.timezone})${
            schedule.reminderSent ? " · reminder sent" : " · reminder 1 hour before"
          }`
        : null,
    };
  });

  return (
    <AppShell email={session.user.email}>
      <RoleEditor
        invites={invites}
        initialTab={firstParam(raw.tab)}
        role={{
          id: role.id,
          title: role.title,
          workMode: role.workMode,
          location: role.location,
          status: role.status,
          slug: role.slug,
          duties: jd.duties,
          stack: jd.stack,
          experience: jd.experience,
          notesForReview: jd.notesForReview,
          mustHaves: asStringList(role.idealProfile?.mustHavesJson),
          experienceSignals: experienceSignalsFrom(role.idealProfile?.rubricJson),
          redFlags: asStringList(role.idealProfile?.redFlagsJson),
          interviewItems: script.items,
          rolePlay: script.rolePlay,
          payAvailabilityCheck: script.payAvailabilityCheck,
          interviewMinutes: normalizeInterviewMinutes(role.interviewMinutes),
          callSeconds: plannedCallSeconds(role.interviewMinutes),
          serverCapSeconds: interviewCapSeconds(),
          shortCall: plannedCallSeconds(role.interviewMinutes) <= 180,
          rubricCategories: rubricCategoriesFrom(role.idealProfile?.rubricJson),
          hasPack: hasInterviewPack(
            role.idealProfile?.interviewScriptJson,
            role.idealProfile?.rubricJson,
          ),
          currency: role.compBenchmark?.currency ?? "PKR",
          baseMin: role.compBenchmark?.baseMin ?? 0,
          baseMax: role.compBenchmark?.baseMax ?? 0,
          commissionNotes: role.compBenchmark?.commissionNotes ?? "AI estimate",
          perks: asStringList(role.compBenchmark?.perksJson),
          market: jd.market || role.location,
        }}
      />
    </AppShell>
  );
}
