import { GoogleGenAI, Type } from "@google/genai";
import { DigestOutputSchema, type DigestOutput, type RawNewsItem } from "./types.js";

export async function summarizeWithGemini(params: {
  apiKey: string;
  candidates: RawNewsItem[];
  maxPerCategory: number;
}): Promise<DigestOutput> {
  if (params.candidates.length === 0) {
    return { items: [] };
  }

  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const allowedUrls = new Set(params.candidates.map((c) => c.url));

  const prompt = `คุณคือบรรณาธิการข่าวเทคโนโลยีสำหรับ Software Developer ชาวไทย
คัดเลือกข่าวที่สำคัญและมีประโยชน์ที่สุดจากรายการด้านล่าง ให้ได้หมวดละไม่เกิน ${params.maxPerCategory} ข่าว (หมวด: it, it_hardware, software_dev, security, ai, ai_dev_tools)

กติกาเคร่งครัด:
1. ใช้เฉพาะข่าวและ source_url ที่อยู่ใน INPUT เท่านั้น ห้ามสร้างลิงก์เองเด็ดขาด
2. เขียน title_th, summary_th และ why_it_matters_th เป็นภาษาไทยที่กระชับ อ่านง่าย คงศัพท์เทคนิคภาษาอังกฤษไว้ตามความเหมาะสม
3. summary_th ยาวไม่เกิน 2 ประโยค และ why_it_matters_th ยาว 1 ประโยคสั้น ๆ
4. ตัดข่าวซ้ำประเด็นเดียวกันออก

INPUT:
${JSON.stringify(params.candidates)}`;

  const response = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: prompt,
    config: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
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
                source_url: { type: Type.STRING },
              },
              required: ["category", "title_th", "summary_th", "why_it_matters_th", "source_url"],
            },
          },
        },
        required: ["items"],
      },
    },
  });

  const parsed = DigestOutputSchema.parse(JSON.parse(response.text || '{"items":[]}'));
  const verified = parsed.items.filter((item) => allowedUrls.has(item.source_url));
  return { items: verified };
}
