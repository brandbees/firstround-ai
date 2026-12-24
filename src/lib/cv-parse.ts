import { extractText, getDocumentProxy } from "unpdf";

export type ParsedProfile = {
  text: string;
  pages: number;
  nameGuess: string | null;
  emails: string[];
  phones: string[];
  linkedinUrls: string[];
  parsedAt: string;
  warning: string | null;
};

function unique(values: string[]) {
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))];
}

function nameGuessFrom(text: string) {
  const line = text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item.length >= 3 && item.length <= 80 && /[A-Za-z]/.test(item) && !item.includes("@"));
  return line ?? null;
}

export async function parseCvPdf(bytes: Buffer): Promise<ParsedProfile> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const extracted = await extractText(pdf, { mergePages: true });
    const text = String(extracted.text ?? "")
      .replace(/\u0000/g, "")
      .trim()
      .slice(0, 20000);
    const emails = unique([...(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [])]);
    const phones = unique([...(text.match(/(?:\+?\d[\d\s().-]{7,}\d)/g) ?? [])]).slice(0, 5);
    const linkedinUrls = unique([
      ...(text.match(/https?:\/\/(?:www\.)?linkedin\.com\/[^\s)]+/gi) ?? []),
      ...(text.match(/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/gi) ?? []),
    ]).slice(0, 3);

    return {
      text,
      pages: extracted.totalPages ?? 0,
      nameGuess: nameGuessFrom(text),
      emails: emails.slice(0, 5),
      phones,
      linkedinUrls,
      parsedAt: new Date().toISOString(),
      warning: text ? null : "No readable text was found in this PDF.",
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
