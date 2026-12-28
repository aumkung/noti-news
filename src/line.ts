import type { Category, DigestOutput, MarketSnapshot, RawNewsItem } from "./types.js";

const LINE_TEXT_LIMIT = 5000;
const LINE_MAX_MESSAGES = 5; // per request; one request counts once per recipient in the quota

const CATEGORIES: { key: Category; label: string }[] = [
  { key: "ai", label: "🤖 AI & LLM" },
  { key: "ai_dev_tools", label: "🛠️ AI Dev Tools" },
  { key: "software_dev", label: "💻 Software Development" },
  { key: "security", label: "🔐 Security" },
  { key: "it_hardware", label: "🖥️ Hardware" },
  { key: "it", label: "🌐 IT ทั่วไป" },
];

function sourceName(url: string, names: Map<string, string>): string {
  const known = names.get(url);
  if (known) return known;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

/** LINE shows plain text only (no markdown), so build a clean text layout. */
export function renderLineMessages(
  digest: DigestOutput,
  markets: MarketSnapshot[],
  candidates: RawNewsItem[]
): string[] {
  const names = new Map(candidates.map((c) => [c.url, c.source]));
  const today = new Date().toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const head: string[] = [`📰 Tech & Market Digest`, today];
  if (digest.overview_th) head.push("", digest.overview_th);
  if (markets.length) {
    head.push("", "📊 ตลาด");
    for (const m of markets) head.push(`• ${m.label}: ${m.priceText}${m.change24h ? ` (${m.change24h})` : ""}`);
  }

  const sections: string[] = [head.join("\n")];
  for (const cat of CATEGORIES) {
    const items = digest.items.filter((i) => i.category === cat.key);
    if (!items.length) continue;
    const lines = [`━━━━━━━━━━`, cat.label];
    items.forEach((item, idx) => {
      const badge = item.source_urls.length > 1 ? ` (${item.source_urls.length} แหล่ง)` : "";
      lines.push(
        "",
        `${idx + 1}. ${item.title_th}${badge}`,
        item.summary_th,
        `💡 ${item.why_it_matters_th}`,
        ...item.source_urls.slice(0, 3).map((u) => `🔗 ${sourceName(u, names)}: ${u}`)
      );
    });
    sections.push(lines.join("\n"));
  }
  if (!digest.items.length) sections.push("วันนี้ยังไม่มีข่าวใหม่ที่ผ่านเกณฑ์");

  // Pack whole sections into at most 5 bubbles of 5000 chars.
  const messages: string[] = [];
  let current = "";
  for (const s of sections) {
    const piece = s.length > LINE_TEXT_LIMIT ? s.slice(0, LINE_TEXT_LIMIT - 1) + "…" : s;
    const next = current ? `${current}\n\n${piece}` : piece;
    if (next.length > LINE_TEXT_LIMIT) {
      messages.push(current);
      current = piece;
    } else {
      current = next;
    }
  }
  if (current) messages.push(current);

  if (messages.length > LINE_MAX_MESSAGES) {
    const kept = messages.slice(0, LINE_MAX_MESSAGES);
    const last = kept[LINE_MAX_MESSAGES - 1];
    kept[LINE_MAX_MESSAGES - 1] = last.slice(0, LINE_TEXT_LIMIT - 40) + "\n\n…(ดูข่าวเต็มใน Discord)";
    return kept;
  }
  return messages;
}

/** Push to one user/group when `to` is set, otherwise broadcast to every friend of the OA. */
export async function sendLine(params: { token: string; to?: string; messages: string[] }): Promise<void> {
  const endpoint = params.to ? "push" : "broadcast";
  const body: Record<string, unknown> = {
    messages: params.messages.map((text) => ({ type: "text", text })),
  };
  if (params.to) body.to = params.to;

  const res = await fetch(`https://api.line.me/v2/bot/message/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${params.token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`LINE ${endpoint} failed (${res.status}): ${await res.text()}`);
  }
}
