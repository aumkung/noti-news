import type { GenerateContentConfig, GoogleGenAI } from "@google/genai";

const MODELS = (process.env.GEMINI_MODELS ?? "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash-lite")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);
const DELAYS_MS = [0, 5000, 15000];
const REQUEST_TIMEOUT_MS = 30000;

function isFatal(err: unknown): boolean {
  // Bad key / bad request will not fix itself. Everything else (503, 429, timeout, 404 model) tries again or moves on.
  const status = (err as { status?: number }).status;
  return status === 400 || status === 401 || status === 403;
}

export async function generateWithRetry(
  ai: GoogleGenAI,
  contents: string,
  config: GenerateContentConfig
): Promise<string> {
  let lastErr: unknown;
  for (const model of MODELS) {
    for (const delay of DELAYS_MS) {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      try {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: { ...config, httpOptions: { timeout: REQUEST_TIMEOUT_MS } },
        });
        return res.text || "";
      } catch (err) {
        lastErr = err;
        if (isFatal(err)) throw err;
        if ((err as { status?: number }).status === 404) break; // model missing: next model now
        console.warn(`[WARN] Gemini ${model} failed (${(err as { status?: number }).status ?? (err as Error).message}), retrying`);
      }
    }
  }
  throw lastErr;
}
