export async function hangupOpenAiCall(openaiCallId: string | null | undefined) {
  if (!openaiCallId || !process.env.OPENAI_API_KEY) return false;
  try {
    const response = await fetch(`https://api.openai.com/v1/realtime/calls/${openaiCallId}/hangup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    });
    return response.ok;
  } catch {
    return false;
  }
}
