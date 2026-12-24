import { mkdir, writeFile } from "fs/promises";
import path from "path";

const CV_DIR = path.join(process.cwd(), "data", "cv");
export const MAX_CV_BYTES = 8 * 1024 * 1024;

export function isPdfBytes(bytes: Buffer) {
  return bytes.length >= 5 && bytes.subarray(0, 5).toString("utf8") === "%PDF-";
}

export async function saveCandidateCv(candidateId: string, bytes: Buffer) {
  await mkdir(CV_DIR, { recursive: true });
  const fileName = `${candidateId}.pdf`;
  await writeFile(path.join(CV_DIR, fileName), bytes);
  return `cv/${fileName}`;
}
