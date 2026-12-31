export const SEARCH_PAGE_LIMIT_NOTE =
  "Unipile returns at most 10 people per page for a classic LinkedIn people search.";

export const SOURCED_STATUSES = ["new", "kept", "rejected"] as const;
export type SourcedStatus = (typeof SOURCED_STATUSES)[number];

/** Shape sent to the browser for a search run. */
export function serializeRun(run: {
  id: string;
  roleId: string;
  accountId: string;
  keywords: string;
  cursor: string | null;
  pagesFetched: number;
  resultCount: number;
  status: string;
  errorCode: string | null;
  createdAt: Date;
}) {
  return {
    id: run.id,
    roleId: run.roleId,
    accountId: run.accountId,
    keywords: run.keywords,
    hasMore: Boolean(run.cursor),
    pagesFetched: run.pagesFetched,
    resultCount: run.resultCount,
    status: run.status,
    errorCode: run.errorCode,
    createdAt: run.createdAt.toISOString(),
    note: SEARCH_PAGE_LIMIT_NOTE,
  };
}

export function isSourcedStatus(value: unknown): value is SourcedStatus {
  return typeof value === "string" && (SOURCED_STATUSES as readonly string[]).includes(value);
}

/** Builds the classic people-search body; only allowed filters are sent. */
export function buildPeopleSearchBody(input: { keywords: string; networkDistance?: number[] }) {
  const keywords = input.keywords.trim().replace(/\s+/g, " ");
  const distances = Array.from(
    new Set((input.networkDistance ?? []).filter((value) => value === 1 || value === 2 || value === 3)),
  );
  const body: { keywords: string; network_distance?: number[] } = { keywords };
  if (distances.length > 0) body.network_distance = distances;
  return body;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Bounded profile text for the scoring prompt. Trims long sections so one
 * profile cannot blow up the model input.
 */
export function profileSummaryForFit(profile: unknown) {
  const record = asRecord(profile) ?? {};
  const specifics = asRecord(record.specifics) ?? {};
  const list = (value: unknown, limit: number) =>
    Array.isArray(value) ? value.slice(0, limit) : undefined;

  const nameParts = [record.first_name, record.last_name].filter(
    (part): part is string => typeof part === "string" && part.trim().length > 0,
  );
  const about = typeof record.about === "string" ? record.about : record.bio;

  const summary = {
    name:
      record.name ??
      record.display_name ??
      (nameParts.length ? nameParts.join(" ") : undefined),
    headline: record.headline ?? record.description,
    location: record.location,
    about: typeof about === "string" ? about.slice(0, 500) : undefined,
    experience: list(specifics.experience ?? record.experience, 6),
    education: list(specifics.education ?? record.education, 3),
    skills: list(specifics.skills ?? record.skills, 12),
  };
  return JSON.stringify(summary).slice(0, 6000);
}
