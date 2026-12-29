import { Panel } from "@/components/ui/panel";
import { ApplySteps } from "../apply-steps";

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function ApplyComplete({
  title,
  name,
  locationLine,
  hasAudio,
  hasTranscript,
}: {
  title: string;
  name: string;
  locationLine: string;
  hasAudio: boolean;
  hasTranscript: boolean;
}) {
  const saved =
    hasAudio && hasTranscript
      ? "Your recording and transcript stay with this role for the hiring team."
      : hasTranscript
        ? "Your transcript is saved. The recording may still be processing."
        : hasAudio
          ? "Your recording is saved. The transcript may still be processing."
          : "This call ended. The hiring team will review what was saved.";

  const nextSteps = [
    { title: "Screening is saved", body: saved },
    {
      title: "The team reviews it",
      body: "A person will look at this first-round voice screen with your PDF. The score is a draft.",
    },
    {
      title: "No second call unless asked",
      body: "You do not need to start this screening again unless the hiring team asks you to.",
    },
  ];

  return (
    <main className="mx-auto w-full px-4 py-8 md:px-8 md:py-12">
      <ApplySteps current="done" />
      <p className="mt-8 text-[16px] font-medium leading-6 text-accent">Interview complete</p>
      <h1 className="mt-2 text-[36px] font-semibold leading-[44px] md:text-[44px] md:leading-[52px]">
        {title}
      </h1>
      <p className="mt-3 text-[18px] leading-7 text-secondary">{locationLine}</p>

      <Panel className="mt-8 p-6 md:p-8">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-12">
          <div>
            <h2 className="text-[28px] font-semibold leading-9 md:text-[32px] md:leading-10">
              Thank you, {firstName(name)}
            </h2>
            <p className="mt-4 text-[18px] leading-7 text-text">
              Your interview is complete. Our team will review it and contact you by email about next
              steps.
            </p>
            <p className="mt-3 text-[18px] leading-7 text-secondary">
              There is nothing else to submit on this page. You can close this tab.
            </p>
          </div>

          <div className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <h3 className="text-[18px] font-semibold leading-7">What happens next</h3>
            <ol className="mt-4 flex flex-col">
              {nextSteps.map((step, index) => (
                <li
                  key={step.title}
                  className={`grid grid-cols-[28px_minmax(0,1fr)] gap-3 py-4 ${
                    index === 0 ? "pt-0" : "border-t border-border"
                  } ${index === nextSteps.length - 1 ? "pb-0" : ""}`}
                >
                  <span className="pt-0.5 text-[16px] font-medium tabular-nums leading-6 text-secondary">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[18px] font-medium leading-7">{step.title}</p>
                    <p className="mt-1 text-[16px] leading-6 text-secondary">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Panel>
    </main>
  );
}
