import type { GenerateContentConfig, GoogleGenAI } from "@google/genai";

const MODELS = ["gemini-3.8-flash", "gemini-2.5-flash"];
const DELAYS_MS = [0, 3000, 8000];

function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number }).status;
  return status === 429 || status === 500 || status === 503 || status === 504;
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
        const res = await ai.models.generateContent({ model, contents, config });
        return res.text || "";
      } catch (err) {
        lastErr = err;
        if (!isRetryable(err)) throw err;
        console.warn(`[WARN] Gemini ${model} failed (${(err as { status?: number }).status}), retrying`);
      }
    }
  }
  throw lastErr;
}
