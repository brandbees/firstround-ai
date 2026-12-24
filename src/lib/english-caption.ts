const NON_LATIN =
  /[\u0900-\u097F\u0A00-\u0A7F\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasNonLatinScript(text: string) {
  return NON_LATIN.test(text);
}

export function englishCaption(text: string) {
  const clean = text.trim();
  if (!clean || hasNonLatinScript(clean)) return "";
  return clean;
}

export function englishTranscript<T extends { text?: string }>(lines: T[]) {
  return lines.flatMap((line) => {
    const text = englishCaption(String(line.text ?? ""));
    return text ? [{ ...line, text }] : [];
  });
}
