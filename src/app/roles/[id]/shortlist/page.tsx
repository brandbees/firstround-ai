import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { PoweredBy } from "@/components/powered-by";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { loadShortlistBoard } from "@/lib/shortlist-query";
import { ShortlistBoard } from "./shortlist-board";

export default async function RoleShortlistPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const { id } = await params;
  const role = await prisma.role.findUnique({
    where: { id },
    select: { id: true, title: true, location: true, ownerId: true },
  });

  if (!role || !session?.user?.id || role.ownerId !== session.user.id) {
    notFound();
  }

  const board = await loadShortlistBoard(role.id);

  return (
    <AppShell email={session.user.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">Shortlist</h1>
            <p className="mt-3 text-[18px] leading-7">
              {role.title} · {role.location}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button href={`/roles/${role.id}/scorecards`} variant="secondary">
              Scorecards
            </Button>
            <Button href={`/roles/${role.id}`} variant="secondary">
              Back to role
            </Button>
          </div>
        </div>
        <ShortlistBoard roleId={role.id} rows={board.ranked} reviewRows={board.review} />
        <PoweredBy />
      </main>
    </AppShell>
  );
}
