import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { fetchAllNews, loadSourcesConfig } from "./ingest.js";

export function verifyLineSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export async function answerNewsQuestion(apiKey: string, question: string): Promise<string> {
  const config = loadSourcesConfig();
  const news = await fetchAllNews(config);
  const items = news.slice(0, 60).map((n) => ({
    category: n.category,
    source: n.source,
    title: n.title,
    url: n.url,
    snippet: n.snippet,
  }));

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `คุณคือผู้ช่วยสรุปข่าวใน LINE ตอบเป็นภาษาไทย สั้น กระชับ
ใช้เฉพาะข่าวใน NEWS ด้านล่างเท่านั้น ห้ามแต่งข่าวเพิ่ม
ตอบคำถามของผู้ใช้ เลือกข่าวที่เกี่ยวข้อง 3-5 ข่าว แต่ละข่าวมีหัวข้อ สรุป 1-2 ประโยค และลิงก์
ถ้าไม่มีข่าวที่เกี่ยวข้อง ให้บอกตรงๆ

QUESTION: ${question}

NEWS:
${JSON.stringify(items)}`;

  const response = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: prompt,
    config: { temperature: 0.2 },
  });

  const text = (response.text || "ขออภัย ตอนนี้สรุปข่าวไม่ได้").trim();
  return text.length > 4900 ? text.slice(0, 4897) + "..." : text;
}

export async function replyLineText(token: string, replyToken: string, text: string): Promise<void> {
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ replyToken, messages: [{ type: "text", text }] }),
  });
  if (!res.ok) {
    throw new Error(`LINE reply failed (${res.status}): ${await res.text()}`);
  }
}
