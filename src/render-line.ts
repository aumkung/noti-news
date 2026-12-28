import type { Category, DigestOutput, MarketSnapshot } from "./types.js";

const CATEGORY_LABELS: Record<Category, string> = {
  it: "🌐 IT ทั่วไป",
  it_hardware: "🖥️ IT Hardware",
  software_dev: "💻 Software Development",
  security: "🔐 Security",
  ai: "🤖 AI & LLM",
  ai_dev_tools: "🛠️ AI Dev Tricks & Tools",
};

export function renderLineDigest(digest: DigestOutput, markets: MarketSnapshot[]): string {
  const todayBkk = new Date().toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const lines: string[] = [`📰 Tech & Market Digest (${todayBkk})`];

  if (markets.length > 0) {
    lines.push("\n📊 ตลาดวันนี้");
    for (const m of markets) {
      const chg = m.change24h ? ` (${m.change24h})` : "";
      lines.push(`• ${m.label}: ${m.priceText}${chg} [ณ ${m.asOfBkk}]`);
    }
  }

  const order: Category[] = [
    "ai",
    "ai_dev_tools",
    "software_dev",
    "security",
    "it_hardware",
    "it",
  ];

  for (const cat of order) {
    const items = digest.items.filter((i) => i.category === cat);
    if (items.length === 0) continue;

    lines.push(`\n${CATEGORY_LABELS[cat]}`);
    for (const item of items) {
      lines.push(`• ${item.title_th}`);
      lines.push(`  ${item.summary_th} (${item.why_it_matters_th})`);
      lines.push(`  🔗 ${item.source_url}`);
    }
  }

  if (digest.items.length === 0) {
    lines.push("\nวันนี้ยังไม่มีข่าวใหม่เพิ่มเติมจากรอบก่อนครับ");
  }

  return lines.join("\n");
}
