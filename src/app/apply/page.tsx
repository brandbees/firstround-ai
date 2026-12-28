import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { Panel } from "@/components/ui/panel";

export default function ApplyIndexPage() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
          <Wordmark />
          <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Candidate</p>
        </div>
      </header>
      <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
        <h1 className="text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
          Screening invite
        </h1>
        <Panel className="mt-8 p-6 md:p-8">
          <h2 className="text-[24px] font-semibold leading-8">Invite required</h2>
          <p className="mt-3 text-[18px] leading-7 text-text">
            Open the personal link from your invitation email. This page cannot start a screening on its own.
          </p>
        </Panel>
      </main>
      <PoweredBy />
    </div>
  );
}
