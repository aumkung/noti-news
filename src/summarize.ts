import { GoogleGenAI, Type } from "@google/genai";
import { generateWithRetry } from "./gemini.js";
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

  const prompt = `à¸„à¸¸à¸“à¸„à¸·à¸­à¸šà¸£à¸£à¸“à¸²à¸˜à¸´à¸à¸²à¸£à¸‚à¹ˆà¸²à¸§à¹€à¸—à¸„à¹‚à¸™à¹‚à¸¥à¸¢à¸µà¸ªà¸³à¸«à¸£à¸±à¸š Software Developer à¸Šà¸²à¸§à¹„à¸—à¸¢
à¸„à¸±à¸”à¹€à¸¥à¸·à¸­à¸à¸‚à¹ˆà¸²à¸§à¸—à¸µà¹ˆà¸ªà¸³à¸„à¸±à¸à¹à¸¥à¸°à¸¡à¸µà¸›à¸£à¸°à¹‚à¸¢à¸Šà¸™à¹Œà¸—à¸µà¹ˆà¸ªà¸¸à¸”à¸ˆà¸²à¸à¸£à¸²à¸¢à¸à¸²à¸£à¸”à¹‰à¸²à¸™à¸¥à¹ˆà¸²à¸‡ à¹ƒà¸«à¹‰à¹„à¸”à¹‰à¸«à¸¡à¸§à¸”à¸¥à¸°à¹„à¸¡à¹ˆà¹€à¸à¸´à¸™ ${params.maxPerCategory} à¸‚à¹ˆà¸²à¸§ (à¸«à¸¡à¸§à¸”: it, it_hardware, software_dev, security, ai, ai_dev_tools)

à¸à¸•à¸´à¸à¸²à¹€à¸„à¸£à¹ˆà¸‡à¸„à¸£à¸±à¸”:
1. à¹ƒà¸Šà¹‰à¹€à¸‰à¸žà¸²à¸°à¸‚à¹ˆà¸²à¸§à¹à¸¥à¸° source_url à¸—à¸µà¹ˆà¸­à¸¢à¸¹à¹ˆà¹ƒà¸™ INPUT à¹€à¸—à¹ˆà¸²à¸™à¸±à¹‰à¸™ à¸«à¹‰à¸²à¸¡à¸ªà¸£à¹‰à¸²à¸‡à¸¥à¸´à¸‡à¸à¹Œà¹€à¸­à¸‡à¹€à¸”à¹‡à¸”à¸‚à¸²à¸”
2. à¹€à¸‚à¸µà¸¢à¸™ title_th, summary_th à¹à¸¥à¸° why_it_matters_th à¹€à¸›à¹‡à¸™à¸ à¸²à¸©à¸²à¹„à¸—à¸¢à¸—à¸µà¹ˆà¸à¸£à¸°à¸Šà¸±à¸š à¸­à¹ˆà¸²à¸™à¸‡à¹ˆà¸²à¸¢ à¸„à¸‡à¸¨à¸±à¸žà¸—à¹Œà¹€à¸—à¸„à¸™à¸´à¸„à¸ à¸²à¸©à¸²à¸­à¸±à¸‡à¸à¸¤à¸©à¹„à¸§à¹‰à¸•à¸²à¸¡à¸„à¸§à¸²à¸¡à¹€à¸«à¸¡à¸²à¸°à¸ªà¸¡
3. summary_th à¸¢à¸²à¸§à¹„à¸¡à¹ˆà¹€à¸à¸´à¸™ 2 à¸›à¸£à¸°à¹‚à¸¢à¸„ à¹à¸¥à¸° why_it_matters_th à¸¢à¸²à¸§ 1 à¸›à¸£à¸°à¹‚à¸¢à¸„à¸ªà¸±à¹‰à¸™ à¹†
4. à¸•à¸±à¸”à¸‚à¹ˆà¸²à¸§à¸‹à¹‰à¸³à¸›à¸£à¸°à¹€à¸”à¹‡à¸™à¹€à¸”à¸µà¸¢à¸§à¸à¸±à¸™à¸­à¸­à¸

INPUT:
${JSON.stringify(params.candidates)}`;

  const responseText = await generateWithRetry(ai, prompt, {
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
  });

  const parsed = DigestOutputSchema.parse(JSON.parse(responseText || '{"items":[]}'));
  const verified = parsed.items.filter((item) => allowedUrls.has(item.source_url));
  return { items: verified };
}
