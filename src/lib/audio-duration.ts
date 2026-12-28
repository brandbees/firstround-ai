import { readInterviewAudio, writeInterviewAudio } from "@/lib/audio-store";
import { withWebmDuration } from "@/lib/webm-duration";

export async function stampInterviewAudioDuration(
  audioUrl: string | null | undefined,
  durationSec: number | null | undefined,
) {
  if (!audioUrl || !durationSec || durationSec <= 0) return;
  const file = await readInterviewAudio(audioUrl);
  if (!file || !file.mimeType.includes("webm")) return;
  const blob = new Blob([new Uint8Array(file.bytes)], { type: file.mimeType });
  const fixed = await withWebmDuration(blob, durationSec * 1000).catch(() => blob);
  const bytes = Buffer.from(await fixed.arrayBuffer());
  if (bytes.length > 0) await writeInterviewAudio(audioUrl, bytes);
}
