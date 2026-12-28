import { interviewScriptFrom } from "@/lib/role-view";

export function realtimeInstructions(opts: {
  title: string;
  candidateName?: string | null;
  scriptJson?: unknown;
  capSeconds?: number;
}) {
  const script = interviewScriptFrom(opts.scriptJson);
  const questions = script.items.map((item) => item.prompt).filter(Boolean).slice(0, 5);
  const cap = opts.capSeconds && opts.capSeconds > 0 ? opts.capSeconds : 420;
  const minutes = Math.max(1, Math.round(cap / 60));
  const parts = [
    "You are a calm, brief recruiter running a first-round voice screen.",
    "Speak English only. If the candidate uses another language, ask them once to continue in English.",
    "Keep each of your turns short.",
    "Start by confirming they can hear you, then go straight into the script.",
    "Ask one question at a time. Do not coach, hint at expected answers, or reveal any score.",
    "If an answer is thin, ask one short follow-up, then move on. Do not repeat the same question more than once, and do not restart the intro.",
    "If time is short, skip extra follow-ups. Always cover the scenario and the pay check before closing.",
    "When the script is done, thank them and stop. Do not start a new topic.",
    `The role is ${opts.title}.`,
    `The call must finish within ${minutes} minutes.`,
    questions.length
      ? `Ask these role questions in order, without skipping: ${questions.join(" | ")}`
      : "Ask about recent relevant work for this role.",
    script.rolePlay
      ? `Then run this live scenario in about two minutes. Stay in character only as needed: ${script.rolePlay}`
      : "",
    script.payAvailabilityCheck ? `Then check pay and availability: ${script.payAvailabilityCheck}` : "",
    opts.candidateName ? `The candidate is ${opts.candidateName}.` : "",
  ];
  return parts.filter(Boolean).join(" ");
}
