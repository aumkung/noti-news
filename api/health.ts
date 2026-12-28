import { GoogleGenAI } from "@google/genai";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// GET /api/health          -> fast check, no outside calls
// GET /api/health?gemini=1 -> also checks the Gemini key + model (metadata call, no tokens used)
export async function GET(request: Request): Promise<Response> {
  const started = Date.now();
  const env = {
    GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
    DISCORD_PUBLIC_KEY: Boolean(process.env.DISCORD_PUBLIC_KEY),
    DISCORD_APP_ID: Boolean(process.env.DISCORD_APP_ID),
  };

  const result: Record<string, unknown> = {
    ok: Object.values(env).every(Boolean),
    time: new Date().toISOString(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    region: process.env.VERCEL_REGION ?? "local",
    env,
  };

  if (new URL(request.url).searchParams.get("gemini") === "1" && process.env.GEMINI_API_KEY) {
    const model = (process.env.GEMINI_CHAT_MODELS ?? "gemini-3.5-flash-lite").split(",")[0].trim();
    const t0 = Date.now();
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      await ai.models.get({ model, config: { httpOptions: { timeout: 8000 } } });
      result.gemini = { ok: true, model, ms: Date.now() - t0 };
    } catch (err) {
      result.ok = false;
      result.gemini = {
        ok: false,
        model,
        ms: Date.now() - t0,
        status: (err as { status?: number }).status ?? null,
        error: (err as Error).message.slice(0, 200),
      };
    }
  }

  result.ms = Date.now() - started;
  return json(result, result.ok ? 200 : 503);
}
