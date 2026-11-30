/**
 * Thin, provider-agnostic JSON LLM call. One of GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY.
 * Model can be overridden with LLM_MODEL. Temperature 0. Returns null if no key is configured.
 */

export function llmProvider(): { provider: "gemini" | "openai" | "anthropic"; model: string } | null {
  const m = process.env.LLM_MODEL;
  if (process.env.GEMINI_API_KEY) return { provider: "gemini", model: m || "gemini-2.5-flash" };
  if (process.env.OPENAI_API_KEY) return { provider: "openai", model: m || "gpt-4.1-mini" };
  if (process.env.ANTHROPIC_API_KEY) return { provider: "anthropic", model: m || "claude-haiku-4-5" };
  return null;
}

let cachedGemini: string | null = null;
/** Pick the newest stable "flash" model the key can use, so a retired default never breaks the app. */
async function geminiModel(): Promise<string> {
  if (cachedGemini) return cachedGemini;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
    });
    const j = await r.json();
    const names: string[] = (j.models || [])
      .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m: { name: string }) => m.name.replace(/^models\//, ""))
      .filter((n: string) => /^gemini-\d+(\.\d+)?-flash$/.test(n)); // stable, non-lite, non-preview
    names.sort((a, b) => parseFloat(b.split("-")[1]) - parseFloat(a.split("-")[1]));
    cachedGemini = names[0] || "gemini-2.5-flash";
  } catch {
    cachedGemini = "gemini-2.5-flash";
  }
  return cachedGemini;
}

export async function llmJson<T>(system: string, user: string, timeoutMs = 15000): Promise<{ data: T; model: string } | null> {
  const p = llmProvider();
  if (!p) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let text = "";
    if (p.provider === "gemini") {
      if (!process.env.LLM_MODEL) p.model = await geminiModel();
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${p.model}:generateContent`,
        {
          method: "POST",
          signal: ctrl.signal,
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0, responseMimeType: "application/json" },
          }),
        },
      );
      if (!r.ok) throw new Error(`Gemini HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = await r.json();
      text = j.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text || "").join("") || "";
    } else if (p.provider === "openai") {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: p.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      });
      if (!r.ok) throw new Error(`OpenAI HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = await r.json();
      text = j.choices?.[0]?.message?.content || "";
    } else {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "content-type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY!,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: p.model,
          max_tokens: 400,
          temperature: 0,
          system: system + "\nRespond with a single JSON object only.",
          messages: [{ role: "user", content: user }],
        }),
      });
      if (!r.ok) throw new Error(`Anthropic HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = await r.json();
      text = j.content?.map((x: { text?: string }) => x.text || "").join("") || "";
    }
    const s = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    return { data: JSON.parse(s) as T, model: `${p.provider}:${p.model}` };
  } finally {
    clearTimeout(timer);
  }
}
