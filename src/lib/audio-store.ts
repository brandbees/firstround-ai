import { mkdir, writeFile } from "fs/promises";
import path from "path";

const AUDIO_DIR = path.join(process.cwd(), "data", "audio");

export function audioFileName(sessionId: string, mimeType: string) {
  const ext = mimeType.includes("mp4")
    ? "m4a"
    : mimeType.includes("ogg")
      ? "ogg"
      : mimeType.includes("wav")
        ? "wav"
        : "webm";
  return `${sessionId}.${ext}`;
}

export async function saveInterviewAudio(sessionId: string, mimeType: string, bytes: Buffer) {
  await mkdir(AUDIO_DIR, { recursive: true });
  const fileName = audioFileName(sessionId, mimeType);
  await writeFile(path.join(AUDIO_DIR, fileName), bytes);
  return `audio/${fileName}`;
}
