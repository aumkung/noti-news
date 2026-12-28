import { GoogleGenAI } from "@google/genai";
import { fetchAllNews, loadSourcesConfig } from "./ingest.js";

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
  const prompt = `à¸„à¸¸à¸“à¸„à¸·à¸­à¸œà¸¹à¹‰à¸Šà¹ˆà¸§à¸¢à¸ªà¸£à¸¸à¸›à¸‚à¹ˆà¸²à¸§à¹ƒà¸™ LINE à¸•à¸­à¸šà¹€à¸›à¹‡à¸™à¸ à¸²à¸©à¸²à¹„à¸—à¸¢ à¸ªà¸±à¹‰à¸™ à¸à¸£à¸°à¸Šà¸±à¸š
à¹ƒà¸Šà¹‰à¹€à¸‰à¸žà¸²à¸°à¸‚à¹ˆà¸²à¸§à¹ƒà¸™ NEWS à¸”à¹‰à¸²à¸™à¸¥à¹ˆà¸²à¸‡à¹€à¸—à¹ˆà¸²à¸™à¸±à¹‰à¸™ à¸«à¹‰à¸²à¸¡à¹à¸•à¹ˆà¸‡à¸‚à¹ˆà¸²à¸§à¹€à¸žà¸´à¹ˆà¸¡
à¸•à¸­à¸šà¸„à¸³à¸–à¸²à¸¡à¸‚à¸­à¸‡à¸œà¸¹à¹‰à¹ƒà¸Šà¹‰ à¹€à¸¥à¸·à¸­à¸à¸‚à¹ˆà¸²à¸§à¸—à¸µà¹ˆà¹€à¸à¸µà¹ˆà¸¢à¸§à¸‚à¹‰à¸­à¸‡ 3-5 à¸‚à¹ˆà¸²à¸§ à¹à¸•à¹ˆà¸¥à¸°à¸‚à¹ˆà¸²à¸§à¸¡à¸µà¸«à¸±à¸§à¸‚à¹‰à¸­ à¸ªà¸£à¸¸à¸› 1-2 à¸›à¸£à¸°à¹‚à¸¢à¸„ à¹à¸¥à¸°à¸¥à¸´à¸‡à¸à¹Œ
à¸–à¹‰à¸²à¹„à¸¡à¹ˆà¸¡à¸µà¸‚à¹ˆà¸²à¸§à¸—à¸µà¹ˆà¹€à¸à¸µà¹ˆà¸¢à¸§à¸‚à¹‰à¸­à¸‡ à¹ƒà¸«à¹‰à¸šà¸­à¸à¸•à¸£à¸‡à¹†

QUESTION: ${question}

NEWS:
${JSON.stringify(items)}`;

  const response = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: prompt,
    config: { temperature: 0.2 },
  });

  const text = (response.text || "à¸‚à¸­à¸­à¸ à¸±à¸¢ à¸•à¸­à¸™à¸™à¸µà¹‰à¸ªà¸£à¸¸à¸›à¸‚à¹ˆà¸²à¸§à¹„à¸¡à¹ˆà¹„à¸”à¹‰").trim();
  return text.length > 4900 ? text.slice(0, 4897) + "..." : text;
}
