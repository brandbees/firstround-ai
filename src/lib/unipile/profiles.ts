import { unipileFetch } from "./client";

/**
 * Reads one LinkedIn profile. Only `_preview` sections are requested by
 * default: Unipile documents that LinkedIn throttles section requests, and the
 * preview sections are enough for a first fit pass.
 */
export async function getUserProfile(input: { accountId: string; userId: string }) {
  return unipileFetch<unknown>({
    path: `/${input.accountId}/users/${encodeURIComponent(input.userId)}`,
    query: {
      // Unipile expects one query param per section; a comma list is rejected.
      with_sections: [
        "linkedin_experience_preview",
        "linkedin_education_preview",
        "linkedin_skills_preview",
      ],
    },
  });
}
