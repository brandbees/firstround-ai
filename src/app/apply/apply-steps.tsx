const STEPS = [
  { id: "details", label: "Details", short: "Details" },
  { id: "pdf", label: "PDF", short: "PDF" },
  { id: "start", label: "Start", short: "Start" },
  { id: "call", label: "Voice screen", short: "Call" },
  { id: "done", label: "Complete", short: "Done" },
] as const;

export type ApplyStepId = (typeof STEPS)[number]["id"];

export function ApplySteps({ current }: { current: ApplyStepId }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current);

  return (
    <ol className="flex w-full items-start">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        const reached = done || active;
        return (
          <li key={step.id} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="flex w-full items-center">
              <span
                className={`h-px flex-1 ${index === 0 ? "bg-transparent" : reached ? "bg-accent" : "bg-border"}`}
                aria-hidden
              />
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-medium tabular-nums leading-none ${
                  reached
                    ? "bg-accent text-accent-ink"
                    : "border border-border bg-surface text-secondary"
                } ${active ? "ring-2 ring-accent/25 ring-offset-2 ring-offset-bg" : ""}`}
                aria-current={active ? "step" : undefined}
              >
                {index + 1}
              </span>
              <span
                className={`h-px flex-1 ${index === STEPS.length - 1 ? "bg-transparent" : index < currentIndex ? "bg-accent" : "bg-border"}`}
                aria-hidden
              />
            </div>
            <p
              className={`mt-2 px-1 text-center text-[12px] font-medium leading-4 sm:text-[15px] sm:leading-5 ${
                active ? "text-text" : "text-secondary"
              }`}
            >
              <span className="sm:hidden">{step.short}</span>
              <span className="hidden sm:inline">{step.label}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function ApplyGuide({ minutesLabel }: { minutesLabel: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3">
      <p className="text-[16px] font-medium leading-6 text-text">Before the call</p>
      <p className="mt-1 text-[16px] leading-6 text-secondary">
        This voice screen is {minutesLabel}. Answer each question directly and keep it short. If a
        live scenario comes up, answer as you would on the job. If a question is still open when time
        ends, the call can continue for up to 3 extra minutes.
      </p>
    </div>
  );
}
