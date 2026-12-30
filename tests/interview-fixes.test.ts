import assert from "node:assert/strict";
import test from "node:test";
import { NOTICE_PERIOD_QUESTION, sanitizeInterviewPrompt } from "../src/lib/interview-script";
import { realtimeInstructions } from "../src/lib/realtime-prompt";
import { REALTIME_TURN_DETECTION, REALTIME_TURN_DETECTION_FALLBACK } from "../src/lib/realtime-vad";
import { interviewScriptFrom } from "../src/lib/role-view";
import { questionCoverage } from "../src/lib/question-coverage";

test("sanitizeInterviewPrompt fixes known grammar and removes pay questions", () => {
  assert.equal(
    sanitizeInterviewPrompt(
      "Tell me about a business opportunity you sourced and advanced that are you most proud of.",
    ),
    "Tell me about a business opportunity you sourced and advanced that you are most proud of.",
  );
  assert.equal(
    sanitizeInterviewPrompt("How are you plan your first 30 days at BrandBees and initiate the business to growth."),
    "How do you plan your first 30 days at BrandBees and start business growth.",
  );
  assert.equal(
    sanitizeInterviewPrompt("What is your current salary and what are your expectations? What is the notice period?"),
    NOTICE_PERIOD_QUESTION,
  );
});

test("interviewScriptFrom returns cleaned prompts", () => {
  const script = interviewScriptFrom({
    questions: [
      { prompt: "How are you plan your first 30 days?", expectedAnswer: "A clear first-month plan." },
      { prompt: "What is your current salary?", expectedAnswer: "Notice period only." },
    ],
    rolePlay: "",
    payAvailabilityCheck: "Ask notice period and weekly hours.",
  });
  assert.deepEqual(script.questions, [
    "How do you plan your first 30 days?",
    NOTICE_PERIOD_QUESTION,
  ]);
});

test("realtimeInstructions ask for humane questions, waiting, and one cross question", () => {
  const text = realtimeInstructions({
    title: "Business Growth Manager",
    scriptJson: {
      questions: [{ prompt: "How are you plan your first 30 days?", expectedAnswer: "Plan." }],
    },
    capSeconds: 900,
  });
  assert.match(text, /Do not read the saved questions word for word/);
  assert.match(text, /Do not copy the saved sentence/);
  assert.match(text, /under 25 words/);
  assert.match(text, /everyday example/);
  assert.match(text, /pause, look back at the earlier questions/);
  assert.match(text, /one short cross question/);
  assert.match(text, /Ask that cross question alone/);
  assert.match(text, /Ask at most one cross question for each saved question/);
  assert.match(text, /Hard rule: after one follow-up/);
  assert.match(text, /Ask each saved question once/);
  assert.match(text, /do not ask that saved question again/);
  assert.match(text, /Never skip ahead/);
  assert.doesNotMatch(text, /still ask every earlier unanswered question next/);
  assert.match(text, /keyboard click/);
  assert.match(text, /Do not start question 1 in the same turn as the hearing check/);
  assert.match(text, /clear spoken yes/);
  assert.match(text, /If they start speaking again, stop talking and listen/);
  assert.match(text, /Do not stop mid-question/);
  assert.match(text, /How do you plan your first 30 days\?/);
  assert.doesNotMatch(text, /in this exact order/);
});

test("questionCoverage counts rephrased asks and answered follow-ups", () => {
  const coverage = questionCoverage(
    [
      "Please give me a brief overview of your customer support experience, including how long you've worked in support and the types of SaaS customers or products you've supported.",
      "Tell me about a complex customer escalation you personally handled. What was happening, what did you do, and how did it end?",
      "What would you want to learn in your first few weeks to understand our customers, support quality expectations, and escalation process?",
    ],
    [
      {
        role: "interviewer",
        text: "Tell me a bit about your support experience, how long you have worked in support, and what SaaS customers you supported.",
      },
      {
        role: "candidate",
        text: "I personally handled a complex escalation. The customer workflow stopped, I took ownership, and it ended the same day after we restored invoices.",
      },
    ],
  );
  assert.equal(coverage.askedCount, 2);
  assert.equal(coverage.plannedCount, 3);
  assert.equal(coverage.skipped.length, 1);
});

test("realtime VAD waits longer and ignores quieter noise", () => {
  assert.equal(REALTIME_TURN_DETECTION.type, "semantic_vad");
  assert.equal(REALTIME_TURN_DETECTION.eagerness, "low");
  assert.equal(REALTIME_TURN_DETECTION.interrupt_response, false);
  assert.equal(REALTIME_TURN_DETECTION_FALLBACK.type, "server_vad");
  assert.equal(REALTIME_TURN_DETECTION_FALLBACK.interrupt_response, false);
  assert.equal(REALTIME_TURN_DETECTION_FALLBACK.silence_duration_ms, 1400);
  assert.ok(REALTIME_TURN_DETECTION_FALLBACK.threshold > 0.5);
});
