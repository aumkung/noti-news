import type { GenerateContentConfig, GoogleGenAI } from "@google/genai";

const DEFAULT_MODELS =
  "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash-lite";

function parseModels(value: string): string[] {
  return value
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
}

export interface RetryOptions {
  models?: string[];
  delaysMs?: number[];
  requestTimeoutMs?: number;
  /** Absolute time (Date.now()) after which no new attempt is started. */
  deadline?: number;
}

/** Daily digest: no hurry, try hard. */
export const BATCH_OPTIONS: RetryOptions = {
  models: parseModels(process.env.GEMINI_MODELS ?? DEFAULT_MODELS),
  delaysMs: [0, 5000, 15000],
  requestTimeoutMs: 30000,
};

/** Chat reply on Vercel (60s hard limit): fast models first, short waits. */
export function chatOptions(deadline: number): RetryOptions {
  return {
    models: parseModels(
      process.env.GEMINI_CHAT_MODELS ??
        "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash,gemini-2.5-flash-lite"
    ),
    delaysMs: [0, 1500],
    requestTimeoutMs: 12000,
    deadline,
  };
}

function isFatal(err: unknown): boolean {
  // Bad key / bad request will not fix itself.
  const status = (err as { status?: number }).status;
  return status === 400 || status === 401 || status === 403;
}

export async function generateWithRetry(
  ai: GoogleGenAI,
  contents: string,
  config: GenerateContentConfig,
  options: RetryOptions = BATCH_OPTIONS
): Promise<string> {
  const models = options.models ?? BATCH_OPTIONS.models!;
  const delays = options.delaysMs ?? BATCH_OPTIONS.delaysMs!;
  const baseTimeout = options.requestTimeoutMs ?? BATCH_OPTIONS.requestTimeoutMs!;
  let lastErr: unknown = new Error("No Gemini attempt was made");

  for (const model of models) {
    for (const delay of delays) {
      if (options.deadline && Date.now() + delay + 2000 > options.deadline) {
        throw new Error(`Gemini deadline reached (last error: ${(lastErr as Error).message})`);
      }
      if (delay) await new Promise((r) => setTimeout(r, delay));

      const timeout = options.deadline
        ? Math.max(2000, Math.min(baseTimeout, options.deadline - Date.now()))
        : baseTimeout;

      try {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: { ...config, httpOptions: { timeout } },
        });
        return res.text || "";
      } catch (err) {
        lastErr = err;
        if (isFatal(err)) throw err;
        const status = (err as { status?: number }).status;
        console.warn(`[WARN] Gemini ${model} failed (${status ?? (err as Error).message}), retrying`);
        if (status === 404) break; // model missing: next model now
      }
    }
  }
  throw lastErr;
}
