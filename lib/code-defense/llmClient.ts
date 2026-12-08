export interface LlmJsonResult<T> {
  data: T | null;
  provider: "gemini" | "openai" | "deterministic-engine";
}

/**
 * Shared server-side JSON LLM helper reusing Gitrium's existing provider environment variables.
 * Never throws or leaks API credentials; transparently returns provider="deterministic-engine" on unavailability.
 */
export async function callGitriumJsonLLM<T>(
  systemInstruction: string,
  userPrompt: string,
  timeoutMs = 10_000
): Promise<LlmJsonResult<T>> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.AI_PROVIDER_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openAiKey) {
    return { data: null, provider: "deterministic-engine" };
  }

  try {
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            response_mime_type: "application/json",
          },
        }),
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        return { data: null, provider: "deterministic-engine" };
      }
      const resData = await response.json();
      const rawText = resData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return { data: null, provider: "deterministic-engine" };
      return { data: JSON.parse(rawText) as T, provider: "gemini" };
    }

    if (openAiKey) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
        }),
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        return { data: null, provider: "deterministic-engine" };
      }
      const resData = await response.json();
      const rawText = resData?.choices?.[0]?.message?.content;
      if (!rawText) return { data: null, provider: "deterministic-engine" };
      return { data: JSON.parse(rawText) as T, provider: "openai" };
    }
  } catch {
    // Transparent fallback to deterministic engine without surfacing provider details
  }

  return { data: null, provider: "deterministic-engine" };
}
