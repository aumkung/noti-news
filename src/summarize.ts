import { GoogleGenAI, Type } from "@google/genai";
import { generateWithRetry } from "./gemini.js";
import { DigestOutputSchema, type DigestOutput, type RawNewsItem } from "./types.js";

export async function summarizeWithGemini(params: {
  apiKey: string;
  candidates: RawNewsItem[];
  maxPerCategory: number;
}): Promise<DigestOutput> {
  if (params.candidates.length === 0) {
    return { overview_th: "", items: [] };
  }

  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const allowedUrls = new Set(params.candidates.map((c) => c.url));

  // Short ids keep the prompt small; the model sees source name so it can merge across outlets.
  const input = params.candidates.map((c) => ({
    category: c.category,
    source: c.source,
    title: c.title,
    url: c.url,
    snippet: c.snippet,
  }));

  const prompt = `คุณคือบรรณาธิการข่าวเทคโนโลยีสำหรับ Software Developer ชาวไทย
INPUT คือข่าวจากหลายสำนัก ข่าวเรื่องเดียวกันอาจมาจากหลายแหล่ง

งานของคุณ:
1. จัดกลุ่มข่าวที่พูดถึง "เรื่องเดียวกัน" เข้าด้วยกัน แล้วสรุปรวมเป็น 1 รายการ
   ใส่ทุก url ของกลุ่มนั้นใน source_urls (ข่าวที่มีหลายแหล่งยืนยัน ถือว่าสำคัญกว่า)
2. ทุกหมวดต้องได้ ${params.maxPerCategory} เรื่องพอดี ถ้าหมวดนั้นมีเรื่องต่างกันพอ
   (หมวด: it, it_hardware, software_dev, security, ai, ai_dev_tools) เรียงจากสำคัญมากไปน้อย
   ถ้ามีไม่พอ ให้ใส่เท่าที่มี อย่าตัดข่าวทิ้งเพียงเพราะดูไม่ใหญ่
   รวมเฉพาะข่าวที่เป็นเหตุการณ์เดียวกันจริงๆ ห้ามรวมข่าวต่างเรื่องเพียงเพราะหัวข้อคล้ายกัน
3. title_th: หัวข้อภาษาไทยสั้น กระชับ ไม่เกิน 80 ตัวอักษร
4. summary_th: 2-3 ประโยค รวมรายละเอียดจากทุกแหล่งในกลุ่ม ใส่ตัวเลข/เวอร์ชัน/ชื่อบริษัทถ้ามี
5. why_it_matters_th: 1 ประโยคสั้น ว่ากระทบ developer อย่างไร
6. overview_th: ภาพรวมของวันนี้ 2-3 ประโยค เล่าเทรนด์หลักที่เห็นจากข่าวทั้งหมด
7. คงศัพท์เทคนิคภาษาอังกฤษไว้ตามความเหมาะสม

กติกาเคร่งครัด:
- ใช้เฉพาะ url ที่อยู่ใน INPUT เท่านั้น ห้ามสร้างลิงก์เอง
- ห้ามแต่งข้อเท็จจริงที่ไม่มีใน INPUT

INPUT:
${JSON.stringify(input)}`;

  const responseText = await generateWithRetry(ai, prompt, {
    temperature: 0.2,
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        overview_th: { type: Type.STRING },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: {
                type: Type.STRING,
                enum: ["it", "it_hardware", "software_dev", "security", "ai", "ai_dev_tools"],
              },
              title_th: { type: Type.STRING },
              summary_th: { type: Type.STRING },
              why_it_matters_th: { type: Type.STRING },
              source_urls: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["category", "title_th", "summary_th", "why_it_matters_th", "source_urls"],
          },
        },
      },
      required: ["overview_th", "items"],
    },
  });

  const raw = JSON.parse(responseText || '{"items":[]}') as {
    overview_th?: string;
    items?: { source_urls?: unknown }[];
  };

  // Drop any URL the model invented before validating; drop items left with none.
  const cleaned = {
    overview_th: raw.overview_th ?? "",
    items: (raw.items ?? [])
      .map((item) => ({
        ...item,
        source_urls: Array.from(
          new Set(
            (Array.isArray(item.source_urls) ? item.source_urls : []).filter(
              (u): u is string => typeof u === "string" && allowedUrls.has(u)
            )
          )
        ),
      }))
      .filter((item) => item.source_urls.length > 0),
  };

  return DigestOutputSchema.parse(cleaned);
}
