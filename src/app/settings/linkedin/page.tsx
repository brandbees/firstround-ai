import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/ui/panel";
import { toClientAccount } from "@/lib/linkedin/guards";
import { prisma } from "@/lib/prisma";
import { linkedinModuleEnabled, unipileApiConfigured } from "@/lib/unipile/config";
import { AccountManager } from "./account-manager";
import { ConnectLinkedIn } from "./connect-linkedin";

const NOTICES: Record<string, string> = {
  connected: "LinkedIn account connected.",
  conflict: "That LinkedIn account is already connected to another user.",
  failed: "The connection did not complete. Try again.",
};

export default async function LinkedInSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  const params = await searchParams;
  const result = typeof params.linkedin === "string" ? params.linkedin : null;
  const notice = result ? (NOTICES[result] ?? null) : null;

  const accounts = session?.user?.id
    ? await prisma.linkedInAccount.findMany({
        where: { ownerId: session.user.id },
        orderBy: { createdAt: "desc" },
      })
    : [];

  const enabled = linkedinModuleEnabled();
  const configured = unipileApiConfigured();

  return (
    <AppShell email={session?.user?.email}>
      <main>
        <h1 className="text-[36px] font-semibold leading-[44px] md:text-[40px] md:leading-[48px]">
          LinkedIn accounts
        </h1>
        <p className="mt-3 max-w-[46rem] text-[18px] leading-7 text-text">
          Connect a recruiter&apos;s own LinkedIn account. FirstRound stores the account id and its status only — no
          password, cookie or session token.
        </p>

        {notice ? (
          <p className="mt-4 text-[16px] font-medium leading-6 text-accent" role="status">
            {notice}
          </p>
        ) : null}

        <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
          <section className="min-w-0">
            <h2 className="mb-4 text-[24px] font-semibold leading-8">Connected accounts</h2>
            <AccountManager accounts={accounts.map(toClientAccount)} />
          </section>

          <aside className="min-w-0">
            <h2 className="mb-4 text-[24px] font-semibold leading-8">Connect</h2>
            <Panel className="p-6">
              <ConnectLinkedIn enabled={enabled} configured={configured} />
              <div className="my-6 border-t border-border" />
              <p className="text-[16px] leading-6 text-text">
                Search, profile reading, invitations and messages are not part of this connection and stay switched
                off.
              </p>
            </Panel>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
