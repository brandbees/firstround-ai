function readCap(name: string, fallback: number) {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.floor(value);
}

/**
 * Daily product-side caps. Both stay far below Unipile's documented defaults
 * (profile 100/day, search 100/day) because LinkedIn flags profile-data volume
 * well before the vendor limiter does.
 */
export function dailyProfileCap() {
  return readCap("LINKEDIN_DAILY_PROFILE_CAP", 20);
}

export function dailySearchCap() {
  return readCap("LINKEDIN_DAILY_SEARCH_CAP", 50);
}
