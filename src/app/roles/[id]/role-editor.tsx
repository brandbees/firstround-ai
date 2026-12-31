"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { InterviewQuestion, RubricCategory } from "@/lib/role-view";
import {
  INTERVIEW_MINUTE_OPTIONS,
  QUESTION_SAFETY_MAX,
  fitWarning,
  normalizeInterviewMinutes,
  questionFit,
} from "@/lib/interview-plan";
import { InvitePanel } from "./invite-panel";

type RoleDraft = {
  id: string;
  title: string;
  workMode: "remote" | "onsite" | "hybrid";
  location: string;
  status: string;
  slug: string;
  duties: string[];
  stack: string[];
  experience: string;
  notesForReview: string;
  mustHaves: string[];
  experienceSignals: string[];
  redFlags: string[];
  interviewItems: InterviewQuestion[];
  rolePlay: string;
  payAvailabilityCheck: string;
  interviewMinutes: 7 | 15 | 30;
  callSeconds: number;
  serverCapSeconds: number;
  shortCall: boolean;
  rubricCategories: RubricCategory[];
  hasPack: boolean;
  currency: string;
  baseMin: number;
  baseMax: number;
  commissionNotes: string;
  perks: string[];
  market: string;
};

function lines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

const ROLE_TABS = [
  { id: "jd", label: "JD" },
  { id: "questions", label: "Interview questions" },
  { id: "scoring", label: "Scoring" },
];

function asRoleTab(value: string) {
  return value === "questions" || value === "scoring" ? value : "jd";
}

export function RoleEditor({
  role,
  invites,
  initialTab,
}: {
  role: RoleDraft;
  invites: {
    id: string;
    name: string;
    email: string;
    inviteUrl: string | null;
    complete: boolean;
    expiresLabel: string | null;
    mailLabel: string;
    scheduleLabel: string | null;
  }[];
  initialTab: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(role);
  const [duties, setDuties] = useState(role.duties.join("\n"));
  const [stack, setStack] = useState(role.stack.join("\n"));
  const [mustHaves, setMustHaves] = useState(role.mustHaves.join("\n"));
  const [signals, setSignals] = useState(role.experienceSignals.join("\n"));
  const [redFlags, setRedFlags] = useState(role.redFlags.join("\n"));
  const [items, setItems] = useState(
    role.interviewItems.length > 0
      ? role.interviewItems.slice(0, QUESTION_SAFETY_MAX)
      : [{ prompt: "", expectedAnswer: "" }],
  );
  const [categories, setCategories] = useState(role.rubricCategories);
  const [perks, setPerks] = useState(role.perks.join("\n"));
  const [pending, setPending] = useState<"save" | "pack" | "open" | "close" | "questions" | "scoring" | null>(
    null,
  );
  const { toast } = useToast();
  const [tab, setTab] = useState(asRoleTab(initialTab));

  useEffect(() => {
    setDraft(role);
    setDuties(role.duties.join("\n"));
    setStack(role.stack.join("\n"));
    setMustHaves(role.mustHaves.join("\n"));
    setSignals(role.experienceSignals.join("\n"));
    setRedFlags(role.redFlags.join("\n"));
    setItems(
      role.interviewItems.length > 0
        ? role.interviewItems.slice(0, QUESTION_SAFETY_MAX)
        : [{ prompt: "", expectedAnswer: "" }],
    );
    setCategories(role.rubricCategories);
    setPerks(role.perks.join("\n"));
  }, [role]);

  function selectTab(next: string) {
    const value = asRoleTab(next);
    setTab(value);
    window.history.replaceState(null, "", value === "jd" ? `/roles/${draft.id}` : `/roles/${draft.id}?tab=${value}`);
  }

  const weightTotal = categories.reduce((sum, item) => sum + (Number.isFinite(item.weight) ? item.weight : 0), 0);
  const callSeconds = Math.min(draft.interviewMinutes * 60, draft.serverCapSeconds);

  function addQuestion() {
    if (items.length >= QUESTION_SAFETY_MAX) {
      toast("Interview can have up to 20 questions", "error");
      return;
    }
    setItems((prev) => [...prev, { prompt: "", expectedAnswer: "" }]);
    toast("Question added");
  }

  function removeQuestion(index: number) {
    if (items.length <= 1) {
      toast("Keep at least one question", "error");
      return;
    }
    setItems((prev) => prev.filter((_, slot) => slot !== index));
    toast("Question removed");
  }

  function addCategory() {
    if (categories.length >= 8) {
      toast("Scoring can have up to 8 categories", "error");
      return;
    }
    const remaining = 100 - weightTotal;
    if (remaining <= 0) {
      toast("Weight total cannot go above 100", "error");
      return;
    }
    setCategories((prev) => [...prev, { name: "", weight: Math.min(10, remaining), whatGoodLooksLike: "" }]);
    toast("Scoring category added");
  }

  function setCategoryWeight(index: number, raw: number) {
    const next = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    setCategories((prev) => {
      const others = prev.reduce(
        (sum, row, slot) => (slot === index ? sum : sum + (Number.isFinite(row.weight) ? row.weight : 0)),
        0,
      );
      const capped = Math.min(next, Math.max(0, 100 - others));
      return prev.map((row, slot) => (slot === index ? { ...row, weight: capped } : row));
    });
  }

  function removeCategory(index: number) {
    if (categories.length <= 1) {
      toast("Keep at least one scoring category", "error");
      return;
    }
    setCategories((prev) => prev.filter((_, slot) => slot !== index));
    toast("Scoring category removed");
  }

  async function saveJd() {
    setPending("save");
    const res = await fetch(`/api/roles/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "jd",
        title: draft.title,
        workMode: draft.workMode,
        location: draft.location,
        duties: lines(duties),
        stack: lines(stack),
        experience: draft.experience,
        mustHaves: lines(mustHaves),
        redFlags: lines(redFlags),
        currency: draft.currency,
        baseMin: Number(draft.baseMin),
        baseMax: Number(draft.baseMax),
        commissionNotes: draft.commissionNotes || "AI estimate",
        perks: lines(perks),
        interviewMinutes: normalizeInterviewMinutes(draft.interviewMinutes),
      }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not save the JD", "error");
      return false;
    }
    toast(
      draft.hasPack
        ? "JD saved. Rebuild questions if the call length changed."
        : "JD saved",
    );
    router.refresh();
    return true;
  }

  async function saveQuestions() {
    const questions = items
      .map((item) => ({
        prompt: item.prompt.trim(),
        expectedAnswer: item.expectedAnswer.trim(),
      }))
      .filter((item) => item.prompt);
    if (questions.length < 1) {
      toast("Add at least one question", "error");
      return false;
    }
    setPending("questions");
    const res = await fetch(`/api/roles/${draft.id}/questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        interviewQuestions: questions,
        rolePlay: draft.rolePlay,
        payAvailabilityCheck: draft.payAvailabilityCheck,
      }),
    });
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      questions?: InterviewQuestion[];
    } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not save questions", "error");
      return false;
    }
    if (body?.questions?.length) setItems(body.questions);
    toast("Questions saved. Expected answers updated.");
    router.refresh();
    return true;
  }

  async function saveScoring() {
    const namedCategories = categories
      .map((item) => ({
        name: item.name.trim(),
        weight: Number.isFinite(item.weight) ? item.weight : 0,
        whatGoodLooksLike: item.whatGoodLooksLike.trim(),
      }))
      .filter((item) => item.name || item.whatGoodLooksLike);
    if (namedCategories.length < 1 || namedCategories.some((item) => !item.name)) {
      toast("Name each scoring category", "error");
      return false;
    }
    if (namedCategories.reduce((sum, item) => sum + item.weight, 0) > 100) {
      toast("Weight total cannot go above 100", "error");
      return false;
    }
    setPending("scoring");
    const res = await fetch(`/api/roles/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "scoring",
        experienceSignals: lines(signals),
        rubricCategories: namedCategories,
      }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not save scoring", "error");
      return false;
    }
    toast("Scoring saved");
    router.refresh();
    return true;
  }

  async function buildPack() {
    const saved = await saveJd();
    if (!saved) return;
    setPending("pack");
    const res = await fetch(`/api/roles/${draft.id}/interview-pack`, { method: "POST" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not build questions and scoring", "error");
      return;
    }
    toast("Questions and scoring ready");
    selectTab("questions");
    router.refresh();
  }

  async function openRole() {
    if (tab === "jd") {
      const saved = await saveJd();
      if (!saved) return;
    }
    if (tab === "questions" && draft.hasPack) {
      const saved = await saveQuestions();
      if (!saved) return;
    }
    if (tab === "scoring" && draft.hasPack) {
      const saved = await saveScoring();
      if (!saved) return;
    }
    setPending("open");
    const res = await fetch(`/api/roles/${draft.id}/open`, { method: "POST" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not open this role", "error");
      return;
    }
    toast("Role opened");
    router.push("/");
  }

  async function closeRole() {
    setPending("close");
    const res = await fetch(`/api/roles/${draft.id}/close`, { method: "POST" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not close this role", "error");
      return;
    }
    toast("Role closed");
    router.push("/");
  }

  return (
    <main>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">
            {draft.title}
          </h1>
          <p className="mt-3 text-[18px] leading-7">
            {draft.status.charAt(0).toUpperCase() + draft.status.slice(1)} · {draft.location}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button href={`/roles/${draft.id}/shortlist`} variant="secondary">
            Shortlist
          </Button>
          <Button href={`/roles/${draft.id}/scorecards`} variant="secondary">
            Scorecards
          </Button>
          <Button href={`/roles/${draft.id}/sourcing`} variant="secondary">
            Sourcing
          </Button>
          <Button href="/" variant="secondary">
            Back to desk
          </Button>
        </div>
      </div>

      {draft.status !== "open" ? (
        <p className="mt-4 text-[18px] leading-7">
          {draft.hasPack
            ? "Questions and scoring are ready. Open the role to invite candidates."
            : "Review the JD, save it, then build questions and scoring for this role."}
        </p>
      ) : null}

      {draft.status === "open" ? <InvitePanel roleId={draft.id} invites={invites} /> : null}

      <div className="mt-8">
        <Tabs tabs={ROLE_TABS} value={tab} onChange={selectTab} />
      </div>

      {tab === "jd" ? (
      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-8">
          <Panel className="p-6">
            <h2 className="text-[24px] font-semibold leading-8">Job description</h2>
            {draft.notesForReview ? (
              <p className="mt-2 text-[16px] leading-6 text-secondary">{draft.notesForReview}</p>
            ) : null}
            <div className="mt-6 grid gap-5">
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Role title
                <Input
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </label>
              <div className="grid gap-5 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                  Work mode
                  <select
                    className="h-12 rounded-lg border border-border bg-surface px-4 text-[18px] leading-7"
                    value={draft.workMode}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        workMode: event.target.value as RoleDraft["workMode"],
                      })
                    }
                  >
                    <option value="remote">Remote</option>
                    <option value="onsite">Onsite</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                  Location
                  <Input
                    value={draft.location}
                    onChange={(event) => setDraft({ ...draft, location: event.target.value })}
                  />
                </label>
              </div>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Interview length
                <select
                  className="h-12 rounded-lg border border-border bg-surface px-4 text-[18px] leading-7"
                  value={draft.interviewMinutes}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      interviewMinutes: normalizeInterviewMinutes(event.target.value),
                    })
                  }
                >
                  {INTERVIEW_MINUTE_OPTIONS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} minutes
                    </option>
                  ))}
                </select>
                <span className="text-[16px] font-normal leading-6 text-secondary">
                  Live call {Math.round(callSeconds / 60)} min
                  {callSeconds < draft.interviewMinutes * 60
                    ? ` · server cap is ${Math.round(callSeconds / 60)} min`
                    : ""}
                  . Usually fits about {questionFit(draft.interviewMinutes).likelyFit} questions.
                </span>
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Duties
                <Textarea value={duties} onChange={(event) => setDuties(event.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Stack and tools
                <Textarea value={stack} onChange={(event) => setStack(event.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Experience
                <Textarea
                  value={draft.experience}
                  onChange={(event) => setDraft({ ...draft, experience: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Must-haves
                <Textarea value={mustHaves} onChange={(event) => setMustHaves(event.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Dealbreakers
                <Textarea value={redFlags} onChange={(event) => setRedFlags(event.target.value)} />
              </label>
            </div>
          </Panel>
        </div>

        <aside className="xl:sticky xl:top-8">
          <Panel className="p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[24px] font-semibold leading-8">Pay</h2>
              <p className="text-[16px] font-medium leading-6 text-accent">Estimate</p>
            </div>
            <p className="mt-2 text-[18px] leading-7">
              {draft.currency} monthly base · {draft.location}
            </p>
            <div className="mt-6 grid gap-5">
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Currency
                <Input
                  value={draft.currency}
                  onChange={(event) => setDraft({ ...draft, currency: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                  Base min
                  <Input
                    type="number"
                    min={0}
                    value={draft.baseMin}
                    onChange={(event) =>
                      setDraft({ ...draft, baseMin: Number(event.target.value) })
                    }
                  />
                </label>
                <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                  Base max
                  <Input
                    type="number"
                    min={0}
                    value={draft.baseMax}
                    onChange={(event) =>
                      setDraft({ ...draft, baseMax: Number(event.target.value) })
                    }
                  />
                </label>
              </div>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Pay notes
                <Textarea
                  value={draft.commissionNotes}
                  onChange={(event) => setDraft({ ...draft, commissionNotes: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Perks
                <Textarea value={perks} onChange={(event) => setPerks(event.target.value)} />
              </label>
            </div>
          </Panel>
        </aside>
      </div>
      ) : null}

      {tab === "questions" ? (
        draft.hasPack ? (
          <div className="mt-8 flex flex-col gap-6">
            <Panel className="p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-[24px] font-semibold leading-8">Interview questions</h2>
                  <p className="mt-1 text-[16px] leading-6 text-secondary">
                    Add or remove questions. Saving updates the expected answers.
                  </p>
                  {fitWarning(items.length, draft.interviewMinutes) ? (
                    <p className="mt-2 text-[16px] leading-6 text-secondary">
                      {fitWarning(items.length, draft.interviewMinutes)}
                    </p>
                  ) : null}
                  {items.length >= QUESTION_SAFETY_MAX ? (
                    <p className="mt-2 text-[16px] leading-6 text-secondary">
                      Interview can have up to 20 questions.
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-[16px] leading-6 text-secondary">
                    {items.length} added · ~{questionFit(draft.interviewMinutes).likelyFit} fit in{" "}
                    {draft.interviewMinutes} min
                  </p>
                  <Button
                    variant="secondary"
                    className="h-10 px-4 text-[16px]"
                    disabled={pending !== null}
                    onClick={addQuestion}
                  >
                    Add question
                  </Button>
                </div>
              </div>
              <ol className="mt-6 divide-y divide-border">
                {items.map((item, index) => (
                  <li key={`q-${index}`} className="grid gap-4 py-5 first:pt-0 last:pb-0 md:grid-cols-[40px_minmax(0,1fr)]">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-bg text-[16px] font-medium leading-6 tabular-nums">
                      {index + 1}
                    </span>
                    <div className="grid gap-3">
                      <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                        Question
                        <Textarea
                          className="min-h-20"
                          value={item.prompt}
                          onChange={(event) =>
                            setItems((prev) =>
                              prev.map((row, slot) =>
                                slot === index ? { ...row, prompt: event.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-2 text-[16px] font-medium leading-6 text-secondary">
                        Expected answer
                        <Textarea
                          className="min-h-20 text-text"
                          value={item.expectedAnswer}
                          onChange={(event) =>
                            setItems((prev) =>
                              prev.map((row, slot) =>
                                slot === index ? { ...row, expectedAnswer: event.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          disabled={items.length <= 1 || pending !== null}
                          onClick={() => removeQuestion(index)}
                          className="h-10 cursor-pointer rounded-lg border border-border px-4 text-[16px] leading-6 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
            <Panel className="p-6">
              <h2 className="text-[24px] font-semibold leading-8">After the questions</h2>
              <p className="mt-1 text-[16px] leading-6 text-secondary">
                These sit outside the role questions. Pay and perks stay with the hiring team.
              </p>
              <div className="mt-6 grid gap-5">
                <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                  Live scenario
                  <span className="font-normal text-secondary">
                    {role.shortCall
                      ? "Used only if time remains on this short test call."
                      : draft.interviewMinutes >= 30
                        ? "About five minutes, after the questions."
                        : draft.interviewMinutes >= 15
                          ? "About three minutes, after the questions."
                          : "About two minutes, after the questions."}
                  </span>
                  <Textarea
                    className="min-h-24"
                    value={draft.rolePlay}
                    onChange={(event) => setDraft({ ...draft, rolePlay: event.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                  Pay and availability
                  <span className="font-normal text-secondary">
                    For the hiring team. The live call does not discuss pay, perks, or a pay range.
                  </span>
                  <Textarea
                    className="min-h-20"
                    value={draft.payAvailabilityCheck}
                    onChange={(event) =>
                      setDraft({ ...draft, payAvailabilityCheck: event.target.value })
                    }
                  />
                </label>
              </div>
            </Panel>
          </div>
        ) : (
          <Panel className="mt-8 p-6">
            <h2 className="text-[24px] font-semibold leading-8">Interview questions</h2>
            <p className="mt-2 text-[18px] leading-7">
              Save this JD first. Then build questions, expected answers, and scoring for this role.
            </p>
          </Panel>
        )
      ) : null}

      {tab === "scoring" ? (
        draft.hasPack ? (
          <div className="mt-8 flex flex-col gap-6">
            <Panel className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[24px] font-semibold leading-8">Scoring</h2>
                  <p className="mt-1 text-[16px] leading-6 text-secondary">
                    Add a category if this role needs one more check.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  className="h-10 px-4 text-[16px]"
                  disabled={categories.length >= 8 || weightTotal >= 100}
                  onClick={addCategory}
                >
                  Add criteria
                </Button>
              </div>
              <p className="mt-4 text-[16px] leading-6 text-secondary">
                Weight total {weightTotal} of 100
              </p>
              <div className="mt-5 grid gap-4">
                {categories.map((item, index) => (
                  <div key={`c-${index}`} className="rounded-lg border border-border p-4">
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_104px_auto] md:items-end">
                      <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                        Category
                        <Input
                          value={item.name}
                          onChange={(event) =>
                            setCategories((prev) =>
                              prev.map((row, slot) =>
                                slot === index ? { ...row, name: event.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                        Weight
                        <Input
                          type="number"
                          min={0}
                          max={Math.max(0, 100 - (weightTotal - item.weight))}
                          value={item.weight}
                          onChange={(event) => setCategoryWeight(index, Number(event.target.value))}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={categories.length <= 1}
                        onClick={() => removeCategory(index)}
                        className="h-12 cursor-pointer rounded-lg border border-border px-4 text-[16px] leading-6 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                    <label className="mt-3 flex flex-col gap-2 text-[16px] font-medium leading-6 text-secondary">
                      What good looks like
                      <Textarea
                        className="min-h-20 text-text"
                        value={item.whatGoodLooksLike}
                        onChange={(event) =>
                          setCategories((prev) =>
                            prev.map((row, slot) =>
                              slot === index
                                ? { ...row, whatGoodLooksLike: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </label>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel className="p-6">
              <label className="flex flex-col gap-2 text-[16px] font-medium leading-6">
                Experience signals
                <Textarea className="min-h-24" value={signals} onChange={(event) => setSignals(event.target.value)} />
              </label>
            </Panel>
          </div>
        ) : (
          <Panel className="mt-8 p-6">
            <h2 className="text-[24px] font-semibold leading-8">Scoring</h2>
            <p className="mt-2 text-[18px] leading-7">
              Save this JD first. Then build questions, expected answers, and scoring for this role.
            </p>
          </Panel>
        )
      ) : null}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        {tab === "jd" ? (
          <>
            <Button disabled={pending !== null} onClick={() => void saveJd()}>
              {pending === "save" ? (
                <>
                  <Spinner className="mr-2" />
                  Saving
                </>
              ) : (
                "Save JD"
              )}
            </Button>
            <Button
              variant="secondary"
              disabled={pending !== null}
              onClick={() => void buildPack()}
            >
              {pending === "pack" ? (
                <>
                  <Spinner className="mr-2" />
                  Building questions
                </>
              ) : draft.hasPack ? (
                "Rebuild questions and scoring"
              ) : (
                "Build questions and scoring"
              )}
            </Button>
          </>
        ) : null}
        {tab === "questions" && draft.hasPack ? (
          <Button disabled={pending !== null} onClick={() => void saveQuestions()}>
            {pending === "questions" ? (
              <>
                <Spinner className="mr-2" />
                Saving questions
              </>
            ) : (
              "Save questions"
            )}
          </Button>
        ) : null}
        {tab === "scoring" && draft.hasPack ? (
          <Button disabled={pending !== null} onClick={() => void saveScoring()}>
            {pending === "scoring" ? (
              <>
                <Spinner className="mr-2" />
                Saving scoring
              </>
            ) : (
              "Save scoring"
            )}
          </Button>
        ) : null}
        {draft.status !== "open" ? (
          <Button
            variant="secondary"
            disabled={pending !== null || !draft.hasPack}
            onClick={() => void openRole()}
          >
            {pending === "open" ? (
              <>
                <Spinner className="mr-2" />
                Opening
              </>
            ) : (
              "Open role"
            )}
          </Button>
        ) : (
          <Button
            variant="secondary"
            disabled={pending !== null}
            onClick={() => void closeRole()}
          >
            {pending === "close" ? (
              <>
                <Spinner className="mr-2" />
                Closing
              </>
            ) : (
              "Close role"
            )}
          </Button>
        )}
      </div>
    </main>
  );
}
