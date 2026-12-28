import Link from "next/link";
import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { Panel } from "@/components/ui/panel";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
          <Wordmark />
          <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Privacy</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[720px] px-4 py-8 md:px-8 md:py-12">
        <h1 className="text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
          Screening privacy
        </h1>
        <Panel className="mt-8 p-6 md:p-8">
          <p className="text-[18px] leading-7">
            This first-round screen is run for the hiring team that invited you. An AI interviewer asks the
            questions. A recording and transcript are saved so a person can review the call.
          </p>
          <ul className="mt-6 flex flex-col gap-4 text-[18px] leading-7">
            <li>The hiring company uses this call only for this role.</li>
            <li>The AI drafts a score. A person decides whether to continue.</li>
            <li>OpenAI processes the voice call, transcript, CV text, and score draft. Email reminders use Resend.</li>
            <li>The recording, transcript, and PDF stay with this role until the hiring team deletes them.</li>
            <li>Ask the hiring team if you want a copy or deletion of your screening data.</li>
          </ul>
          <p className="mt-6 text-[16px] leading-6 text-secondary">
            <Link href="/apply" className="underline decoration-border underline-offset-4 hover:text-text">
              Back to screening
            </Link>
          </p>
        </Panel>
      </main>
      <PoweredBy />
    </div>
  );
}
