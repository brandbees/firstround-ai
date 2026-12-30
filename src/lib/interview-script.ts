const PAY_QUESTION =
  /\b(salary|compensation|pay range|current pay|expected pay|pay expectations?)\b/i;

export const NOTICE_PERIOD_QUESTION =
  "What is your notice period, and how many hours a week can you work?";

export function sanitizeInterviewPrompt(prompt: string) {
  let text = prompt.trim().replace(/\s+/g, " ");
  if (!text) return "";

  text = text
    .replace(/\bthat are you most proud of\b/gi, "that you are most proud of")
    .replace(/\bHow are you plan\b/g, "How do you plan")
    .replace(/\bhow are you plan\b/g, "how do you plan")
    .replace(/\bhow long it going to take\b/gi, "how long will it take")
    .replace(/\binitiate the business to growth\b/gi, "start business growth");

  if (PAY_QUESTION.test(text) || (/\bpay\b/i.test(text) && /\bexpectations?\b/i.test(text))) {
    return NOTICE_PERIOD_QUESTION;
  }

  return text;
}

export function sanitizeInterviewQuestions<T extends { prompt: string }>(questions: T[]) {
  return questions.map((item) => ({
    ...item,
    prompt: sanitizeInterviewPrompt(item.prompt),
  }));
}
