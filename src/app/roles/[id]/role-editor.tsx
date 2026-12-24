"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { InterviewQuestion, RubricCategory } from "@/lib/role-view";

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
  applyUrl,
  initialTab,
}: {
  role: RoleDraft;
  applyUrl: string;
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
    role.interviewItems.length > 0 ? role.interviewItems : [{ prompt: "", expectedAnswer: "" }],
  );
  const [categories, setCategories] = useState(role.rubricCategories);
  const [perks, setPerks] = useState(role.perks.join("\n"));
  const [pending, setPending] = useState<"save" | "pack" | "open" | null>(null);
  const { toast } = useToast();
  const [tab, setTab] = useState(asRoleTab(initialTab));

  useEffect(() => {
    setDraft(role);
    setDuties(role.duties.join("\n"));
    setStack(role.stack.join("\n"));
    setMustHaves(role.mustHaves.join("\n"));
    setSignals(role.experienceSignals.join("\n"));
    setRedFlags(role.redFlags.join("\n"));
    setItems(role.interviewItems.length > 0 ? role.interviewItems : [{ prompt: "", expectedAnswer: "" }]);
    setCategories(role.rubricCategories);
    setPerks(role.perks.join("\n"));
  }, [role]);

  function selectTab(next: string) {
    const value = asRoleTab(next);
    setTab(value);
    window.history.replaceState(null, "", value === "jd" ? `/roles/${draft.id}` : `/roles/${draft.id}?tab=${value}`);
  }

  async function save() {
    setPending("save");
    const res = await fetch(`/api/roles/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: draft.title,
        workMode: draft.workMode,
        location: draft.location,
        duties: lines(duties),
        stack: lines(stack),
        experience: draft.experience,
        mustHaves: lines(mustHaves),
        experienceSignals: lines(signals),
        redFlags: lines(redFlags),
        interviewQuestions: items
          .map((item) => ({
            prompt: item.prompt.trim(),
            expectedAnswer: item.expectedAnswer.trim(),
          }))
          .filter((item) => item.prompt),
        rolePlay: draft.rolePlay,
        payAvailabilityCheck: draft.payAvailabilityCheck,
        rubricCategories: categories.filter((item) => item.name.trim()),
        currency: draft.currency,
        baseMin: Number(draft.baseMin),
        baseMax: Number(draft.baseMax),
        commissionNotes: draft.commissionNotes || "AI estimate",
        perks: lines(perks),
      }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not save the JD", "error");
      return false;
    }
    toast("JD saved");
    router.refresh();
    return true;
  }

  async function buildPack() {
    const saved = await save();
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
    router.refresh();
  }

  async function openRole() {
    const saved = await save();
    if (!saved) return;
    setPending("open");
    const res = await fetch(`/api/roles/${draft.id}/open`, { method: "POST" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    setPending(null);
    if (!res.ok) {
      toast(body?.error ?? "Could not open this role", "error");
      return;
    }
    toast("Role opened");
    router.refresh();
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
          {draft.status === "open" ? <CopyLink url={applyUrl} /> : null}
          <Button href={`/roles/${draft.id}/scorecards`} variant="secondary">
            Scorecards
          </Button>
          <Button href="/" variant="secondary">
            Back to desk
          </Button>
        </div>
      </div>

      {draft.status !== "open" ? (
        <p className="mt-4 text-[18px] leading-7">
          {draft.hasPack
            ? "Questions and scoring are ready. Open the role to share its candidate link."
            : "Review the JD, save it, then build questions and scoring for this role."}
        </p>
      ) : null}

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
                Commission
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
          <Panel className="mt-8 p-6">
            <h2 className="text-[24px] font-semibold leading-8">Interview questions</h2>
            <div className="mt-6 grid gap-6">
              {items.map((item, index) => (
                <div key={`q-${index}`} className="grid gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
                  <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                    Question {index + 1}
                    <Textarea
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
                  <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                    Expected answer
                    <Textarea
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
                </div>
              ))}
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Live scenario
                <Textarea
                  value={draft.rolePlay}
                  onChange={(event) => setDraft({ ...draft, rolePlay: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Pay and availability
                <Textarea
                  value={draft.payAvailabilityCheck}
                  onChange={(event) =>
                    setDraft({ ...draft, payAvailabilityCheck: event.target.value })
                  }
                />
              </label>
            </div>
          </Panel>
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
          <Panel className="mt-8 p-6">
            <h2 className="text-[24px] font-semibold leading-8">Scoring</h2>
            <p className="mt-2 text-[18px] leading-7">This role only. A person approves it.</p>
            <div className="mt-6 grid gap-5">
              {categories.map((item, index) => (
                <div key={`c-${index}`} className="grid gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
                  <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_120px]">
                    <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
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
                    <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                      Weight
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={item.weight}
                        onChange={(event) =>
                          setCategories((prev) =>
                            prev.map((row, slot) =>
                              slot === index ? { ...row, weight: Number(event.target.value) } : row,
                            ),
                          )
                        }
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                    What good looks like
                    <Textarea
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
              <label className="flex flex-col gap-2 text-[18px] font-medium leading-7">
                Experience signals
                <Textarea value={signals} onChange={(event) => setSignals(event.target.value)} />
              </label>
            </div>
          </Panel>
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
        <Button disabled={pending !== null} onClick={() => void save()}>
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
        ) : null}
      </div>
    </main>
  );
}
