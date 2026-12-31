import { unipileFetch } from "./client";
import { readSearchPage, type SearchPage } from "./types";

export type PeopleSearchBody = {
  keywords: string;
  network_distance?: number[];
};

/**
 * Classic LinkedIn people search. Unipile returns at most 10 people per page,
 * so results are paginated with `cursor`. Not retried automatically: a search
 * is a counted provider call and must not double-fire on a slow response.
 */
export async function searchPeoplePage(input: {
  accountId: string;
  body: PeopleSearchBody;
  cursor?: string | null;
}): Promise<SearchPage> {
  const data = await unipileFetch<unknown>({
    method: "POST",
    path: `/${input.accountId}/linkedin/search/people`,
    query: input.cursor ? { cursor: input.cursor } : undefined,
    body: input.body,
    retry: false,
  });
  return readSearchPage(data);
}
