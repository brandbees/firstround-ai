const MODEL = process.env.OPENAI_CHAT_MODEL?.trim() || "gpt-6-luna";

type JsonSchema = Record<string, unknown>;

function extractOutputText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as Record<string, unknown>;
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }

  const output = Array.isArray(data.output) ? data.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === "string" && text.trim()) return text;
    }
  }
  return null;
}

export type ChatUsage = {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
};

function extractUsage(payload: unknown): ChatUsage {
  if (!payload || typeof payload !== "object") {
    return { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  }
  const usage = (payload as { usage?: unknown }).usage;
  if (!usage || typeof usage !== "object") {
    return { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  }
  const row = usage as Record<string, unknown>;
  const details = (row.input_tokens_details ?? {}) as Record<string, unknown>;
  const n = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return {
    inputTokens: n(row.input_tokens),
    outputTokens: n(row.output_tokens),
    cachedTokens: n(details.cached_tokens),
  };
}

export async function completeJsonWithUsage<T>(opts: {
  name: string;
  schema: JsonSchema;
  instructions: string;
  input: string;
}): Promise<{ data: T; usage: ChatUsage; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set on the server");
  }

  const body = {
    model: MODEL,
    reasoning: { effort: "none" },
    instructions: opts.instructions,
    input: opts.input,
    prompt_cache_key: `firstround-${opts.name}`.slice(0, 64),
    text: {
      format: {
        type: "json_schema",
        name: opts.name,
        strict: true,
        schema: opts.schema,
      },
    },
  };

  let upstream = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!upstream.ok && upstream.status === 400) {
    const withoutCache = {
      model: body.model,
      reasoning: body.reasoning,
      instructions: body.instructions,
      input: body.input,
      text: body.text,
    };
    upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(withoutCache),
    });
  }

  const payload = (await upstream.json().catch(() => null)) as unknown;
  if (!upstream.ok) {
    throw new Error("OpenAI request failed");
  }

  const text = extractOutputText(payload);
  if (!text) {
    throw new Error("OpenAI returned no JSON");
  }

  return { data: JSON.parse(text) as T, usage: extractUsage(payload), model: MODEL };
}

export async function completeJson<T>(opts: {
  name: string;
  schema: JsonSchema;
  instructions: string;
  input: string;
}): Promise<T> {
  const result = await completeJsonWithUsage<T>(opts);
  return result.data;
}

export function chatModel() {
  return MODEL;
}
