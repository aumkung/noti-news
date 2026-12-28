import { waitUntil } from "@vercel/functions";
import { answerNewsQuestion } from "../src/chat.js";
import { editOriginalResponse, verifyDiscordSignature } from "../src/discord.js";

export const maxDuration = 60;

interface Interaction {
  type: number; // 1 = PING, 2 = slash command
  token: string;
  data?: { name?: string; options?: { name: string; value: string }[] };
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(request: Request): Promise<Response> {
  const publicKey = process.env.DISCORD_PUBLIC_KEY;
  const appId = process.env.DISCORD_APP_ID;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!publicKey || !appId || !geminiKey) {
    return new Response("Server not configured", { status: 500 });
  }

  const rawBody = await request.text();
  const ok = verifyDiscordSignature(
    rawBody,
    request.headers.get("x-signature-ed25519"),
    request.headers.get("x-signature-timestamp"),
    publicKey
  );
  if (!ok) return new Response("Invalid signature", { status: 401 });

  const interaction = JSON.parse(rawBody) as Interaction;

  if (interaction.type === 1) return json({ type: 1 });

  if (interaction.type === 2 && interaction.data?.name === "news") {
    const topic = interaction.data.options?.find((o) => o.name === "topic")?.value?.trim();
    const question = topic ? `ข่าว ${topic} วันนี้` : "สรุปข่าวเด่นวันนี้";

    waitUntil(
      (async () => {
        try {
          const answer = await answerNewsQuestion(geminiKey, question);
          await editOriginalResponse(appId, interaction.token, answer);
        } catch (err) {
          console.error(err);
          await editOriginalResponse(
            appId,
            interaction.token,
            "ขออภัย เกิดข้อผิดพลาด ลองใหม่อีกครั้งนะครับ"
          ).catch(() => {});
        }
      })()
    );

    return json({ type: 5 }); // "thinking..." now, real answer follows
  }

  return json({ type: 4, data: { content: "ไม่รู้จักคำสั่งนี้" } });
}
