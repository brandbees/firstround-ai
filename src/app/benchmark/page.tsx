import { PoweredBy } from "@/components/powered-by";
import { Wordmark } from "@/components/wordmark";
import { BenchmarkForm } from "./benchmark-form";

export default function BenchmarkPage() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 md:px-8">
          <Wordmark />
          <p className="shrink-0 text-[16px] font-medium leading-6 text-secondary">Pay estimate</p>
        </div>
      </header>
      <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
        <h1 className="text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
          Role pay estimate
        </h1>
        <p className="mt-3 max-w-2xl text-[18px] leading-7 text-secondary">
          Type the role, location, and work mode. The number is an AI estimate for hiring, not a salary
          survey.
        </p>
        <div className="mt-8">
          <BenchmarkForm />
        </div>
      </main>
      <PoweredBy />
    </div>
  );
}
