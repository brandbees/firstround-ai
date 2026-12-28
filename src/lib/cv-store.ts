import { mkdir, readFile, unlink, writeFile } from "fs/promises";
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

export async function readCandidateCv(cvFileUrl: string | null | undefined) {
  if (!cvFileUrl) return null;
  const fileName = path.basename(cvFileUrl);
  if (!/^[a-z0-9]+\.pdf$/i.test(fileName)) return null;
  try {
    const bytes = await readFile(path.join(CV_DIR, fileName));
    return { bytes, fileName };
  } catch {
    return null;
  }
}

export async function deleteCandidateCv(candidateId: string, cvFileUrl?: string | null) {
  const names = new Set(
    [cvFileUrl ? path.basename(cvFileUrl) : "", `${candidateId}.pdf`].filter((name) =>
      /^[a-z0-9]+\.pdf$/i.test(name),
    ),
  );
  await Promise.all([...names].map((fileName) => unlink(path.join(CV_DIR, fileName)).catch(() => undefined)));
}
