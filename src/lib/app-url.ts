export function appBaseUrl() {
  const raw = (process.env.APP_URL ?? "http://localhost:3000").trim().replace(/\/$/, "");
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("APP_URL must be http or https");
  }
  return url.origin;
}

export function appUrl(path: string) {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    throw new Error("Redirect path must stay on this app");
  }
  return new URL(path, `${appBaseUrl()}/`);
}
