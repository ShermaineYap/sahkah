/**
 * Thin, provider-agnostic JSON LLM call. One of GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY.
 * Model can be overridden with LLM_MODEL. Temperature 0. Returns null if no key is configured.
 */

export function llmProvider(): { provider: "gemini" | "openai" | "anthropic"; model: string } | null {
  const m = process.env.LLM_MODEL;
  if (process.env.GEMINI_API_KEY) return { provider: "gemini", model: m || "auto (newest Flash-Lite pair raced, Flash fallback)" };
  if (process.env.OPENAI_API_KEY) return { provider: "openai", model: m || "gpt-4.1-mini" };
  if (process.env.ANTHROPIC_API_KEY) return { provider: "anthropic", model: m || "claude-haiku-4-5" };
  return null;
}

let cachedGemini: string[] | null = null;
/** Ordered list of usable Gemini "flash" models (newest stable first, then lite), so one overloaded or retired model never breaks the step. */
async function geminiModels(): Promise<string[]> {
  if (cachedGemini) return cachedGemini;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
    });
    const j = await r.json();
    const names: string[] = (j.models || [])
      .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m: { name: string }) => m.name.replace(/^models\//, ""))
      .filter((n: string) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n));
    const ver = (n: string) => parseFloat(n.split("-")[1]);
    const lite = (n: string) => (n.endsWith("-lite") ? 1 : 0);
    names.sort((a, b) => lite(b) - lite(a) || ver(b) - ver(a)); // lite first: faster, less contended
    cachedGemini = names.length ? [...names.filter((n) => n.endsWith("-lite")).slice(0, 2), ...names.filter((n) => !n.endsWith("-lite")).slice(0, 2)] : ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  } catch {
    cachedGemini = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  }
  return cachedGemini;
}

async function geminiCall(model: string, system: string, user: string, timeoutMs: number, noThinking = true): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", ...(noThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
      }),
    });
    if (r.status === 400 && noThinking) { clearTimeout(timer); return geminiCall(model, system, user, timeoutMs, false); }
    if (!r.ok) throw new Error(`Gemini ${model} HTTP ${r.status}`);
    const j = await r.json();
    return j.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text || "").join("") || "";
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error(`Gemini ${model} timed out`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function llmJson<T>(system: string, user: string, timeoutMs = 15000): Promise<{ data: T; model: string } | null> {
  const p = llmProvider();
  if (!p) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let text = "";
    if (p.provider === "gemini") {
      const models = process.env.LLM_MODEL ? [process.env.LLM_MODEL] : await geminiModels();
      const errors: string[] = [];
      // Race the first two candidates; if both fail, try the rest one by one.
      const attempt = (m: string) => geminiCall(m, system, user, 9000).then((t) => { if (!t) throw new Error(`Gemini ${m} empty`); return { t, m }; });
      try {
        const win = await Promise.any(models.slice(0, 2).map(attempt));
        text = win.t; p.model = win.m;
      } catch (e) {
        for (const er of (e as AggregateError).errors ?? [e]) errors.push((er as Error).message);
        for (const m of models.slice(2)) {
          try { const r = await attempt(m); text = r.t; p.model = r.m; break; } catch (er) { errors.push((er as Error).message); }
        }
      }
      if (!text) throw new Error(errors.join("; "));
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
