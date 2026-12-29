const DEFAULT_AVAILABILITY_CHECK =
  "Ask notice period and weekly hours. Do not discuss pay, salary, compensation, benefits, perks, or any pay range.";

export function candidatePayCheck(text: string) {
  const place = text.match(/Confirm they can work [^.]+/i)?.[0];
  return (place ? `${place}. ${DEFAULT_AVAILABILITY_CHECK}` : DEFAULT_AVAILABILITY_CHECK).slice(0, 280);
}

export function spokenPayCheck(input: {
  workMode: string;
  location: string;
}) {
  const place =
    input.workMode === "onsite"
      ? `onsite in ${input.location}`
      : input.workMode === "hybrid"
        ? `hybrid in ${input.location}`
        : `remote with ${input.location}`;
  return `Confirm they can work ${place}. ${DEFAULT_AVAILABILITY_CHECK}`.slice(0, 280);
}

export function liveAvailabilityCheck(input: {
  workMode?: string | null;
  location?: string | null;
}) {
  if (input.workMode && input.location) {
    return spokenPayCheck({ workMode: input.workMode, location: input.location });
  }
  return DEFAULT_AVAILABILITY_CHECK;
}

export function isPayFlag(flag: string) {
  return /(salary|pay range|compensation|\bpay\b|pkr|usd|perks?|benefits?|base pay|expected pay)/i.test(flag);
}
