import { GoogleGenAI } from "@google/genai";
import { chatOptions, generateWithRetry } from "./gemini.js";
import { fetchAllNews, loadSourcesConfig } from "./ingest.js";

// Vercel kills the function at 60s. Stop trying at 50s so the error reply still gets out.
const CHAT_BUDGET_MS = 50000;
const FEED_TIMEOUT_MS = 8000;

export async function answerNewsQuestion(apiKey: string, question: string): Promise<string> {
  const deadline = Date.now() + CHAT_BUDGET_MS;
  const config = loadSourcesConfig();
  const news = await fetchAllNews(config, FEED_TIMEOUT_MS);
  const items = news.slice(0, 60).map((n) => ({
    category: n.category,
    source: n.source,
    title: n.title,
    url: n.url,
    snippet: n.snippet,
  }));

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `คุณคือผู้ช่วยสรุปข่าวใน Discord ตอบเป็นภาษาไทย สั้น กระชับ รวมไม่เกิน 1800 ตัวอักษร
ใช้เฉพาะข่าวใน NEWS ด้านล่างเท่านั้น ห้ามแต่งข่าวเพิ่ม
ตอบคำถามของผู้ใช้ เลือกข่าวที่เกี่ยวข้อง 3-5 ข่าว แต่ละข่าวมีหัวข้อ สรุป 1-2 ประโยค และลิงก์
ถ้าไม่มีข่าวที่เกี่ยวข้อง ให้บอกตรงๆ

QUESTION: ${question}

NEWS:
${JSON.stringify(items)}`;

  const responseText = await generateWithRetry(
    ai,
    prompt,
    { temperature: 0.2 },
    chatOptions(deadline)
  );
  const text = (responseText || "ขออภัย ตอนนี้สรุปข่าวไม่ได้").trim();
  return text.length > 1900 ? text.slice(0, 1897) + "..." : text;
}
