import { config } from '../lib/config.js';

export class GeminiError extends Error {
  constructor(code, message) { super(message); this.code = code; this.name = 'GeminiError'; }
}

export const geminiConfigured = () => Boolean(config.geminiKey());

/** Minimal Gemini REST client (JSON mode). The API key is read from the server env and sent in a header, never logged. */
export async function callGemini({ system, prompt, schema, temperature = 0.1 }) {
  const key = config.geminiKey();
  if (!key) throw new GeminiError('no_key', 'GEMINI_API_KEY is not configured.');
  const model = config.geminiModel();
  const url = `${config.geminiBase()}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, responseMimeType: 'application/json', responseSchema: schema, ...(/^gemini-2\./.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
  };
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.geminiTimeoutMs),
    });
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new GeminiError('timeout', 'Gemini timed out.');
    throw new GeminiError('network', 'Could not reach Gemini.');
  }
  if (res.status === 401 || res.status === 403) throw new GeminiError('auth', 'Gemini rejected the API key.');
  if (res.status === 429) throw new GeminiError('rate_limit', 'Gemini rate limit reached.');
  if (!res.ok) throw new GeminiError('http', `Gemini returned HTTP ${res.status}.`);
  let data;
  try { data = await res.json(); } catch { throw new GeminiError('bad_json', 'Gemini returned an unreadable response.'); }
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ?? '';
  if (!text) throw new GeminiError('bad_json', 'Gemini returned an empty response.');
  try { return JSON.parse(text); } catch { throw new GeminiError('bad_json', 'Gemini returned invalid JSON.'); }
}
