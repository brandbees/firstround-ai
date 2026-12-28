import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { loadDesk, parseDeskFilters } from "@/lib/desk-query";
import { sendDueReminders } from "@/lib/reminders";
import { DeskBoard } from "./desk-board";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function DeskPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  const raw = await searchParams;
  if (session?.user?.id) {
    await sendDueReminders().catch(() => undefined);
  }
  const filters = parseDeskFilters({
    q: firstParam(raw.q),
    status: firstParam(raw.status),
    mode: firstParam(raw.mode),
    page: firstParam(raw.page),
  });

  const initial = session?.user?.id
    ? await loadDesk(session.user.id, filters)
    : {
        stats: { open: 0, draft: 0, closed: 0, candidates: 0, finished: 0 },
        roles: [],
        page: 1,
        pageCount: 1,
        filteredCount: 0,
        from: 0,
        to: 0,
        q: filters.q,
        status: filters.status,
        mode: filters.mode,
      };

  return (
    <AppShell email={session?.user?.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">
              Desk
            </h1>
            <p className="mt-3 text-[18px] leading-7 text-text">
              Roles, candidate invites, and finished first-round screens.
            </p>
          </div>
          <Button href="/roles/new">New role</Button>
        </div>
        <DeskBoard initial={initial} />
      </main>
    </AppShell>
  );
}
