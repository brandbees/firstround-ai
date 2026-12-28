const DEFAULT_PAY_CHECK =
  "Ask their own expected monthly base, notice period, and weekly hours. Do not mention a pay range, market estimate, or offer.";

export function candidatePayCheck(text: string) {
  const place = text.match(/Confirm they can work [^.]+/i)?.[0];
  if (/AI estimate|listed range|pay range|market estimate|(?:PKR|USD|GBP|EUR|AED)\s*[\d,]+/i.test(text)) {
    return (place ? `${place}. ${DEFAULT_PAY_CHECK}` : DEFAULT_PAY_CHECK).slice(0, 280);
  }

  const cleaned = text.replace(/\s{2,}/g, " ").trim();
  if (!cleaned) return DEFAULT_PAY_CHECK;
  if (!/own expected|their own|candidate.?s own/i.test(cleaned)) {
    return `${cleaned.replace(/[. ]+$/, "")}. ${DEFAULT_PAY_CHECK}`.slice(0, 280);
  }
  return cleaned.slice(0, 280);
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
  return `Confirm they can work ${place}. ${DEFAULT_PAY_CHECK}`.slice(0, 280);
}
