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
  { key: "economy", label: "💰 เศรษฐกิจ" },
  { key: "stocks", label: "📈 หุ้น" },
  { key: "crypto", label: "🪙 คริปโต" },
  { key: "startup", label: "🚀 สตาร์ทอัพ & ธุรกิจ" },
  { key: "world", label: "🌍 ข่าวโลก" },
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

// ---------- Flex Message (carousel: 1 cover card + 1 card per category) ----------

const CATEGORY_COLORS: Record<Category, string> = {
  ai: "#7C3AED",
  ai_dev_tools: "#0891B2",
  software_dev: "#2563EB",
  security: "#DC2626",
  it_hardware: "#D97706",
  it: "#059669",
  economy: "#CA8A04",
  stocks: "#16A34A",
  crypto: "#EA580C",
  startup: "#DB2777",
  world: "#475569",
};

const FLEX_MAX_BYTES = 45000; // LINE limit for a carousel is 50 KB of JSON

type Flex = Record<string, unknown>;

function uriAction(url: string): Flex | undefined {
  return /^https?:\/\//.test(url) && url.length <= 1000
    ? { type: "uri", label: "เปิด", uri: url }
    : undefined;
}

function text(t: string, extra: Flex = {}): Flex {
  return { type: "text", text: t || "-", wrap: true, ...extra };
}

function coverBubble(
  digest: DigestOutput,
  markets: MarketSnapshot[],
  today: string,
  sourceCount: number
): Flex {
  const marketRows: Flex[] = markets.map((m) => {
    const down = m.change24h?.startsWith("-");
    return {
      type: "box",
      layout: "horizontal",
      contents: [
        text(m.label, { size: "sm", color: "#555555", flex: 5 }),
        text(m.priceText, { size: "sm", weight: "bold", align: "end", flex: 5 }),
        text(m.change24h ? `${down ? "▼" : "▲"} ${m.change24h}` : " ", {
          size: "xs",
          align: "end",
          flex: 3,
          color: down ? "#DC2626" : "#16A34A",
          gravity: "center",
        }),
      ],
    };
  });

  return {
    type: "bubble",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: "#111827",
      paddingAll: "16px",
      contents: [
        text("📰 Tech & Market Digest", { color: "#FFFFFF", weight: "bold", size: "lg" }),
        text(today, { color: "#9CA3AF", size: "xs", margin: "sm" }),
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "md",
      contents: [
        text("ภาพรวมวันนี้", { weight: "bold", size: "sm", color: "#111827" }),
        text(digest.overview_th || "ยังไม่มีภาพรวม", { size: "sm", color: "#374151" }),
        ...(marketRows.length
          ? [{ type: "separator", margin: "lg" }, text("📊 ตลาด", { weight: "bold", size: "sm", margin: "lg" }), ...marketRows]
          : []),
      ],
    },
    footer: {
      type: "box",
      layout: "vertical",
      contents: [
        text(`${digest.items.length} เรื่อง จาก ${sourceCount} แหล่ง • ปัดดูทีละหมวด › ไม่ใช่คำแนะนำการลงทุน`, {
          size: "xxs",
          color: "#9CA3AF",
          align: "center",
        }),
      ],
    },
  };
}

function categoryBubble(
  label: string,
  color: string,
  items: DigestOutput["items"],
  names: Map<string, string>,
  summaryMax: number
): Flex {
  const blocks: Flex[] = [];
  items.forEach((item, idx) => {
    if (idx > 0) blocks.push({ type: "separator", margin: "lg" });
    const summary =
      item.summary_th.length > summaryMax ? item.summary_th.slice(0, summaryMax - 1) + "…" : item.summary_th;
    const sources = item.source_urls.slice(0, 3).map((u) => {
      const action = uriAction(u);
      return text(`🔗 ${sourceName(u, names)}`, {
        size: "xxs",
        color: color,
        flex: 0,
        ...(action ? { action } : {}),
      });
    });
    const titleAction = uriAction(item.source_urls[0]);
    blocks.push({
      type: "box",
      layout: "vertical",
      spacing: "sm",
      margin: idx > 0 ? "lg" : "none",
      contents: [
        text(`${idx + 1}. ${item.title_th}`, {
          weight: "bold",
          size: "sm",
          color: "#111827",
          ...(titleAction ? { action: titleAction } : {}),
        }),
        text(summary, { size: "xs", color: "#4B5563" }),
        text(`💡 ${item.why_it_matters_th}`, { size: "xs", color: "#6B7280" }),
        {
          type: "box",
          layout: "horizontal",
          spacing: "md",
          contents: [
            ...(item.source_urls.length > 1
              ? [text(`📚 ${item.source_urls.length} แหล่ง`, { size: "xxs", color: "#9CA3AF", flex: 0 })]
              : []),
            ...sources,
          ],
        },
      ],
    });
  });

  return {
    type: "bubble",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: color,
      paddingAll: "14px",
      contents: [text(label, { color: "#FFFFFF", weight: "bold", size: "md" })],
    },
    body: { type: "box", layout: "vertical", contents: blocks },
  };
}

/** One Flex carousel message. Shrinks summaries if the JSON gets near LINE's size limit. */
export function renderLineFlex(
  digest: DigestOutput,
  markets: MarketSnapshot[],
  candidates: RawNewsItem[]
): Flex {
  const names = new Map(candidates.map((c) => [c.url, c.source]));
  const today = new Date().toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const sourceCount = new Set(digest.items.flatMap((i) => i.source_urls.map((u) => sourceName(u, names)))).size;

  const build = (summaryMax: number, perBubble: number): Flex => {
    const bubbles: Flex[] = [coverBubble(digest, markets, today, sourceCount)];
    for (const cat of CATEGORIES) {
      const items = digest.items.filter((i) => i.category === cat.key).slice(0, perBubble);
      if (items.length) bubbles.push(categoryBubble(cat.label, CATEGORY_COLORS[cat.key], items, names, summaryMax));
    }
    const alt = `📰 Tech Digest ${today}: ${digest.items.map((i) => i.title_th).join(" | ")}`;
    return {
      type: "flex",
      altText: alt.length > 400 ? alt.slice(0, 399) + "…" : alt,
      contents: { type: "carousel", contents: bubbles.slice(0, 12) },
    };
  };

  // Shrink text first, then show fewer stories per card, until it fits LINE's 50 KB limit.
  const steps: [number, number][] = [[400, 99], [250, 99], [150, 99], [150, 3], [100, 3], [100, 2], [60, 2], [40, 1]];
  for (const [max, per] of steps) {
    const msg = build(max, per);
    if (Buffer.byteLength(JSON.stringify(msg), "utf8") <= FLEX_MAX_BYTES) return msg;
  }
  return build(40, 1);
}

/** Push to one user/group when `to` is set, otherwise broadcast to every friend of the OA. */
export async function sendLine(params: {
  token: string;
  to?: string;
  messages: (string | Flex)[];
}): Promise<void> {
  const endpoint = params.to ? "push" : "broadcast";
  const body: Record<string, unknown> = {
    messages: params.messages.map((m) => (typeof m === "string" ? { type: "text", text: m } : m)),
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
