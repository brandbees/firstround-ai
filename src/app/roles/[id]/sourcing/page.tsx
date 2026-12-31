import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/ui/panel";
import { toClientSourced } from "@/lib/linkedin/store";
import { serializeRun } from "@/lib/linkedin/sourcing";
import { prisma } from "@/lib/prisma";
import { linkedinSearchEnabled, unipileApiConfigured } from "@/lib/unipile/config";
import { isMaskedName } from "@/lib/unipile/types";
import { SourcingBoard } from "./sourcing-board";

export default async function SourcingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const { id } = await params;
  const role = await prisma.role.findUnique({ where: { id } });

  if (!role || !session?.user?.id || role.ownerId !== session.user.id) {
    notFound();
  }

  const accounts = await prisma.linkedInAccount.findMany({
    where: { ownerId: session.user.id, unipileAccountId: { not: null } },
    orderBy: { createdAt: "desc" },
  });
  const readyAccounts = accounts
    .filter((account) => account.status === "running" && !account.isLocked && !account.pausedAt)
    .map((account) => ({ id: account.id, displayName: account.displayName }));
  const blocked = accounts.find(
    (account) => account.status !== "running" || account.isLocked || Boolean(account.pausedAt),
  );
  const pausedNotice =
    readyAccounts.length === 0 && blocked
      ? `${blocked.displayName} is ${blocked.status}${blocked.pausedAt ? " and paused" : ""}${
          blocked.lastError ? ` (${blocked.lastError})` : ""
        }. Reconnect or resume it under Settings → LinkedIn before sourcing.`
      : null;

  const [candidates, run] = await Promise.all([
    prisma.sourcedCandidate.findMany({
      where: { roleId: role.id },
      orderBy: [{ fitScore: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    prisma.linkedInSearchRun.findFirst({
      where: { roleId: role.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const searchEnabled = linkedinSearchEnabled();
  const configured = unipileApiConfigured();

  return (
    <AppShell email={session.user.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[36px] font-semibold leading-[44px] md:text-[40px] md:leading-[48px]">
              Sourcing
            </h1>
            <p className="mt-2 text-[18px] leading-7 text-text">{role.title}</p>
          </div>
          <Link
            href={`/roles/${role.id}`}
            className="inline-flex h-10 items-center rounded-lg border border-border bg-surface px-4 text-[16px] font-medium leading-6 text-text hover:bg-bg"
          >
            Back to role
          </Link>
        </div>

        {!searchEnabled ? (
          <Panel className="mt-6 p-6">
            <p className="text-[18px] font-medium leading-7">Sourcing is switched off</p>
            <p className="mt-2 text-[16px] leading-6 text-text">
              LinkedIn search is disabled on this environment. Enable it only with the signed approval in place.
            </p>
          </Panel>
        ) : null}

        <div className="mt-8">
          <SourcingBoard
            roleId={role.id}
            roleTitle={role.title}
            defaultKeywords={role.title}
            accounts={readyAccounts}
            candidates={candidates.map(toClientSourced)}
            maskedCount={
              candidates.filter((candidate) => !candidate.profileFetchedAt && isMaskedName(candidate.name))
                .length
            }
            pausedNotice={pausedNotice}
            run={run ? serializeRun(run) : null}
            searchEnabled={searchEnabled}
            configured={configured}
          />
        </div>
      </main>
    </AppShell>
  );
}
