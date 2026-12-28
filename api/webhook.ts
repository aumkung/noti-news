import { answerNewsQuestion, replyLineText, verifyLineSignature } from "../src/chat.js";

export const maxDuration = 60;

interface LineEvent {
  type: string;
  replyToken?: string;
  message?: { type: string; text?: string };
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.LINE_CHANNEL_SECRET;
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!secret || !token || !geminiKey) {
    return new Response("Server not configured", { status: 500 });
  }

  const rawBody = await request.text();
  if (!verifyLineSignature(rawBody, request.headers.get("x-line-signature"), secret)) {
    return new Response("Invalid signature", { status: 401 });
  }

  const events = (JSON.parse(rawBody) as { events?: LineEvent[] }).events ?? [];
  for (const ev of events) {
    if (ev.type !== "message" || ev.message?.type !== "text" || !ev.replyToken) continue;
    const question = ev.message.text?.trim();
    if (!question) continue;
    try {
      const answer = await answerNewsQuestion(geminiKey, question);
      await replyLineText(token, ev.replyToken, answer);
    } catch (err) {
      console.error(err);
      await replyLineText(token, ev.replyToken, "ขออภัย เกิดข้อผิดพลาด ลองใหม่อีกครั้งนะครับ").catch(() => {});
    }
  }
  return new Response("OK", { status: 200 });
}
