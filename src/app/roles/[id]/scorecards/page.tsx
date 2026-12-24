import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { loadScorecards } from "@/lib/scorecard-query";
import { ScorecardBoard } from "./scorecard-board";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function RoleScorecardsPage({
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
    select: { id: true, title: true, location: true, status: true, ownerId: true },
  });

  if (!role || !session?.user?.id || role.ownerId !== session.user.id) {
    notFound();
  }

  const scorecards = await loadScorecards(role.id, {
    q: firstParam(raw.q),
    status: firstParam(raw.status),
    score: firstParam(raw.score),
    page: firstParam(raw.page),
  });

  return (
    <AppShell email={session.user.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">Scorecards</h1>
            <p className="mt-3 text-[18px] leading-7">
              {role.title} · {role.location}
            </p>
          </div>
          <Button href={`/roles/${role.id}`} variant="secondary">
            Back to role
          </Button>
        </div>
        <ScorecardBoard roleId={role.id} initial={scorecards} />
      </main>
    </AppShell>
  );
}
