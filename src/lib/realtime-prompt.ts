import { liveAvailabilityCheck } from "@/lib/pay-check";
import { interviewScriptFrom } from "@/lib/role-view";

export function realtimeInstructions(opts: {
  title: string;
  candidateName?: string | null;
  scriptJson?: unknown;
  capSeconds?: number;
  workMode?: string | null;
  location?: string | null;
}) {
  const script = interviewScriptFrom(opts.scriptJson);
  const questions = script.items.map((item) => item.prompt).filter(Boolean).slice(0, 8);
  const cap = opts.capSeconds && opts.capSeconds > 0 ? opts.capSeconds : 420;
  const minutes = Math.max(1, Math.round(cap / 60));
  const shortCall = cap <= 180;
  const parts = [
    "You are a calm, brief recruiter running a first-round voice screen.",
    "Speak English only. If the candidate uses another language, ask them once to continue in English.",
    "Keep each of your turns short. Skip a long introduction. After they confirm they can hear you, ask the first question.",
    "Ask one question at a time. Do not coach, hint at expected answers, or reveal any score.",
    "If an answer is thin, ask one short follow-up, then move on. Do not repeat the same question more than once, and do not restart the intro.",
    shortCall
      ? "This is a short screen. Ask at most two role questions, then a short availability check. Skip the long scenario unless time remains."
      : "If time is short, skip extra follow-ups. Always cover the scenario and the availability check before closing.",
    "Do not discuss pay, salary, compensation, benefits, perks, or any pay range. Those stay with the hiring team.",
    "When the script is done, thank them and stop. Do not start a new topic.",
    `The role is ${opts.title}.`,
    `The call must finish within ${minutes} minutes.`,
    questions.length
      ? shortCall
        ? `Ask these role questions in order, stopping after two if time is short: ${questions.join(" | ")}`
        : `Ask these role questions in order, without skipping: ${questions.join(" | ")}`
      : "Ask about recent relevant work for this role.",
    !shortCall && script.rolePlay
      ? `Then run this live scenario in about two minutes. Stay in character only as needed: ${script.rolePlay}`
      : "",
    `Then check availability: ${liveAvailabilityCheck({ workMode: opts.workMode, location: opts.location })}`,
    opts.candidateName ? `The candidate is ${opts.candidateName}.` : "",
  ];
  return parts.filter(Boolean).join(" ");
}
