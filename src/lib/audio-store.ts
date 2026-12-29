import { mkdir, readFile, unlink, writeFile } from "fs/promises";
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
  const filePath = path.join(AUDIO_DIR, fileName);
  try {
    const existing = await readFile(filePath);
    if (existing.length > bytes.length) return `audio/${fileName}`;
  } catch {
    // First save for this session.
  }
  await writeFile(filePath, bytes);
  return `audio/${fileName}`;
}

export function audioMimeFromName(fileName: string) {
  if (fileName.endsWith(".m4a")) return "audio/mp4";
  if (fileName.endsWith(".ogg")) return "audio/ogg";
  if (fileName.endsWith(".wav")) return "audio/wav";
  if (fileName.endsWith(".mp3")) return "audio/mpeg";
  return "audio/webm";
}

export async function deleteInterviewAudio(sessionId: string, audioUrl?: string | null) {
  const names = new Set(
    [audioUrl ? path.basename(audioUrl) : "", `${sessionId}.webm`, `${sessionId}.m4a`, `${sessionId}.ogg`, `${sessionId}.wav`].filter(
      (name) => /^[a-z0-9]+\.(webm|m4a|ogg|wav|mp3)$/i.test(name),
    ),
  );
  await Promise.all(
    [...names].map((fileName) => unlink(path.join(AUDIO_DIR, fileName)).catch(() => undefined)),
  );
}

export async function writeInterviewAudio(audioUrl: string, bytes: Buffer) {
  const fileName = path.basename(audioUrl);
  if (!/^[a-z0-9]+\.(webm|m4a|ogg|wav|mp3)$/i.test(fileName)) return;
  await writeFile(path.join(AUDIO_DIR, fileName), bytes);
}

export async function readInterviewAudio(audioUrl: string | null | undefined) {
  if (!audioUrl) return null;
  const fileName = path.basename(audioUrl);
  if (!/^[a-z0-9]+\.(webm|m4a|ogg|wav|mp3)$/i.test(fileName)) return null;
  try {
    const bytes = await readFile(path.join(AUDIO_DIR, fileName));
    return { bytes, mimeType: audioMimeFromName(fileName), fileName };
  } catch {
    return null;
  }
}
