import { prisma } from "@/lib/prisma";
import { candidateSpoke } from "@/lib/score";
import { SEED_ROLE_SLUG } from "@/lib/seed-role";

export const DESK_PAGE_SIZE = 10;

export type DeskRoleRow = {
  id: string;
  title: string;
  status: string;
  workMode: string;
  location: string;
  candidates: number;
  updatedLabel: string;
};

export type DeskPayload = {
  stats: {
    open: number;
    draft: number;
    closed: number;
    candidates: number;
    finished: number;
  };
  roles: DeskRoleRow[];
  page: number;
  pageCount: number;
  filteredCount: number;
  from: number;
  to: number;
  q: string;
  status: string;
  mode: string;
};

function workModeLabel(mode: string) {
  if (mode === "onsite") return "Onsite";
  if (mode === "hybrid") return "Hybrid";
  return "Remote";
}

export function parseDeskFilters(input: {
  q?: string | null;
  status?: string | null;
  mode?: string | null;
  page?: string | null;
}) {
  const q = (input.q ?? "").trim();
  const status = ["open", "draft", "closed"].includes(input.status ?? "")
    ? (input.status as string)
    : "all";
  const mode = ["remote", "hybrid", "onsite"].includes(input.mode ?? "")
    ? (input.mode as string)
    : "all";
  const page = Math.max(1, Number.parseInt(input.page ?? "", 10) || 1);
  return { q, status, mode, page };
}

export async function loadDesk(ownerId: string, filters: ReturnType<typeof parseDeskFilters>): Promise<DeskPayload> {
  const ownerWhere = { ownerId, slug: { not: SEED_ROLE_SLUG } };
  const filterWhere = {
    ...ownerWhere,
    ...(filters.q ? { title: { contains: filters.q, mode: "insensitive" as const } } : {}),
    ...(filters.status !== "all" ? { status: filters.status as "open" | "draft" | "closed" } : {}),
    ...(filters.mode !== "all" ? { workMode: filters.mode as "remote" | "hybrid" | "onsite" } : {}),
  };

  const [open, draft, closed, candidates, finishedRows, filteredCount] = await Promise.all([
    prisma.role.count({ where: { ...ownerWhere, status: "open" } }),
    prisma.role.count({ where: { ...ownerWhere, status: "draft" } }),
    prisma.role.count({ where: { ...ownerWhere, status: "closed" } }),
    prisma.candidate.count({ where: { role: ownerWhere } }),
    prisma.interviewSession.findMany({
      where: {
        role: ownerWhere,
        status: { in: ["completed", "expired"] },
      },
      select: { transcriptJson: true },
    }),
    prisma.role.count({ where: filterWhere }),
  ]);
  const finished = finishedRows.filter((row) => candidateSpoke(row.transcriptJson)).length;

  const pageCount = Math.max(1, Math.ceil(filteredCount / DESK_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const rows = await prisma.role.findMany({
    where: filterWhere,
    orderBy: { updatedAt: "desc" },
    skip: (page - 1) * DESK_PAGE_SIZE,
    take: DESK_PAGE_SIZE,
    include: { _count: { select: { candidates: true } } },
  });

  return {
    stats: { open, draft, closed, candidates, finished },
    roles: rows.map((role) => ({
      id: role.id,
      title: role.title,
      status: role.status,
      workMode: workModeLabel(role.workMode),
      location: role.location,
      candidates: role._count.candidates,
      updatedLabel: role.updatedAt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
    })),
    page,
    pageCount,
    filteredCount,
    from: filteredCount === 0 ? 0 : (page - 1) * DESK_PAGE_SIZE + 1,
    to: Math.min(page * DESK_PAGE_SIZE, filteredCount),
    q: filters.q,
    status: filters.status,
    mode: filters.mode,
  };
}
