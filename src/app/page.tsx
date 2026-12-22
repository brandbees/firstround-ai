import { Check, Flag } from "lucide-react";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Table, Td, Th, THead } from "@/components/ui/table";
import { prisma } from "@/lib/prisma";

function asList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function statusLabel(status?: string) {
  if (!status) return "Open";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default async function DeskPage() {
  const session = await auth();
  const role = await prisma.role.findUnique({
    where: { slug: "brandbees-head-of-sales" },
    include: {
      idealProfile: true,
      candidates: {
        orderBy: { createdAt: "desc" },
        include: {
          sessions: {
            orderBy: { createdAt: "desc" },
            take: 1,
            include: { score: true },
          },
        },
      },
    },
  });

  const candidates = role?.candidates ?? [];
  const mustHaves = asList(role?.idealProfile?.mustHavesJson);
  const redFlags = asList(role?.idealProfile?.redFlagsJson);

  return (
    <AppShell email={session?.user?.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">
              {role?.title ?? "Open role"}
            </h1>
            {role ? (
              <p className="mt-3 text-[18px] leading-7 text-text">
                {statusLabel(role.status)}
                {role.location ? ` · ${role.location}` : ""}
              </p>
            ) : null}
          </div>
          <Button href="/voice">Open voice screen</Button>
        </div>

        <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
          <section className="min-w-0">
            <h2 className="mb-4 text-[24px] font-semibold leading-8">Pipeline</h2>
            <Panel>
              <Table>
                <THead>
                  <tr>
                    <Th className="w-[54%] md:w-[36%]">Candidate</Th>
                    <Th className="hidden w-[24%] md:table-cell">Source</Th>
                    <Th align="right" className="w-[23%] md:w-[16%]">
                      Score
                    </Th>
                    <Th className="hidden w-[24%] md:table-cell">Last screen</Th>
                  </tr>
                </THead>
                <tbody>
                  {candidates.length === 0 ? (
                    <tr>
                      <Td colSpan={4} className="py-8">
                        <p className="text-[24px] font-semibold leading-8">No candidates yet</p>
                        <p className="mt-2 text-[18px] leading-7 text-text">
                          Candidates appear here after they apply.
                        </p>
                      </Td>
                    </tr>
                  ) : (
                    candidates.map((candidate) => {
                      const last = candidate.sessions[0];
                      const score = last?.score?.totalScore ?? candidate.fitScore;
                      return (
                        <tr key={candidate.id} className="h-16 border-t border-border hover:bg-bg">
                          <Td>
                            <p className="font-medium">{candidate.name}</p>
                            <p className="text-[16px] font-medium leading-6 text-text">{candidate.email}</p>
                          </Td>
                          <Td className="hidden md:table-cell">{candidate.source.replaceAll("_", " ")}</Td>
                          <Td align="right">{score == null ? "—" : score}</Td>
                          <Td className="hidden md:table-cell">{last?.status ?? "—"}</Td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Panel>
          </section>

          <aside className="min-w-0">
            <h2 className="mb-4 text-[24px] font-semibold leading-8">Role brief</h2>
            <Panel className="p-6">
              <p className="text-[16px] font-medium leading-6">Must-haves</p>
              <ul className="mt-3 flex flex-col gap-3">
                {mustHaves.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[18px] leading-7 text-text">
                    <Check size={18} strokeWidth={1.5} className="mt-1 shrink-0 text-text" />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="my-6 border-t border-border" />
              <p className="text-[16px] font-medium leading-6">Red flags</p>
              <ul className="mt-3 flex flex-col gap-3">
                {redFlags.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[18px] leading-7 text-text">
                    <Flag size={18} strokeWidth={1.5} className="mt-1 shrink-0 text-text" />
                    {item}
                  </li>
                ))}
              </ul>
            </Panel>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
