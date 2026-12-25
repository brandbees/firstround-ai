export type InterviewIceServer = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

export function interviewIceServers(): InterviewIceServer[] {
  const servers: InterviewIceServer[] = [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
  ];
  const urls = (process.env.TURN_URLS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const username = process.env.TURN_USERNAME?.trim();
  const credential = process.env.TURN_CREDENTIAL?.trim();
  if (urls.length && username && credential) {
    servers.push({ urls, username, credential });
  }
  return servers;
}
