import type { Category, DigestOutput, MarketSnapshot, RawNewsItem } from "./types.js";

export interface DiscordEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  timestamp?: string;
}

const CATEGORIES: { key: Category; label: string; color: number }[] = [
  { key: "ai", label: "🤖 AI & LLM", color: 0x8b5cf6 },
  { key: "ai_dev_tools", label: "🛠️ AI Dev Tools", color: 0x06b6d4 },
  { key: "software_dev", label: "💻 Software Development", color: 0x3b82f6 },
  { key: "security", label: "🔐 Security", color: 0xef4444 },
  { key: "it_hardware", label: "🖥️ Hardware", color: 0xf59e0b },
  { key: "it", label: "🌐 IT ทั่วไป", color: 0x10b981 },
  { key: "economy", label: "💰 เศรษฐกิจ", color: 0xeab308 },
  { key: "stocks", label: "📈 หุ้น", color: 0x22c55e },
  { key: "crypto", label: "🪙 คริปโต", color: 0xf97316 },
  { key: "startup", label: "🚀 สตาร์ทอัพ & ธุรกิจ", color: 0xec4899 },
  { key: "world", label: "🌍 ข่าวโลก", color: 0x64748b },
];

const DESC_LIMIT = 4096;
const MESSAGE_CHAR_LIMIT = 4500; // Discord: 6000 chars across all embeds in one message
const MESSAGE_EMBED_LIMIT = 10;

function cut(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

function sourceName(url: string, names: Map<string, string>): string {
  const known = names.get(url);
  if (known) return known;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

function marketField(m: MarketSnapshot) {
  const chg = m.change24h ?? "";
  const arrow = chg.startsWith("-") ? "🔻" : chg ? "🟢" : "";
  return {
    name: m.label,
    value: `**${m.priceText}**${chg ? `\n${arrow} ${chg} (24h)` : ""}`,
    inline: true,
  };
}

export function renderDiscordDigest(
  digest: DigestOutput,
  markets: MarketSnapshot[],
  candidates: RawNewsItem[]
): DiscordEmbed[] {
  const names = new Map(candidates.map((c) => [c.url, c.source]));
  const now = new Date();
  const todayBkk = now.toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const sourceCount = new Set(candidates.map((c) => c.source)).size;

  const header: DiscordEmbed = {
    title: "📰 Tech & Market Digest",
    description: cut(
      `**${todayBkk}**${digest.overview_th ? `\n\n${cut(digest.overview_th, 1500)}` : ""}`,
      DESC_LIMIT
    ),
    color: 0x5865f2,
    fields: markets.map(marketField),
    footer: {
      text: `${digest.items.length} เรื่อง • คัดจาก ${candidates.length} ข่าว ${sourceCount} แหล่ง • สรุปโดย Gemini • ไม่ใช่คำแนะนำการลงทุน`,
    },
    timestamp: now.toISOString(),
  };

  const embeds: DiscordEmbed[] = [header];

  for (const cat of CATEGORIES) {
    const items = digest.items.filter((i) => i.category === cat.key);
    if (items.length === 0) continue;

    const blocks = items.map((item, idx) => {
      const links = item.source_urls
        .slice(0, 4)
        .map((u) => `[${sourceName(u, names)}](${u})`)
        .join(" · ");
      const badge = item.source_urls.length > 1 ? ` 📚 ${item.source_urls.length} แหล่ง` : "";
      return [
        `**${idx + 1}. ${cut(item.title_th, 200)}**${badge}`,
        cut(item.summary_th, 700),
        `> 💡 ${cut(item.why_it_matters_th, 300)}`,
        `🔗 ${links}`,
      ].join("\n");
    });

    // Add whole blocks only, so a story is never cut in half.
    let description = "";
    for (const block of blocks) {
      const next = description ? `${description}\n\n${block}` : block;
      if (next.length > DESC_LIMIT) {
        if (!description) description = cut(block, DESC_LIMIT);
        break;
      }
      description = next;
    }

    embeds.push({ title: cat.label, description, color: cat.color });
  }

  if (digest.items.length === 0) {
    embeds.push({ description: "วันนี้ยังไม่มีข่าวใหม่ที่ผ่านเกณฑ์", color: 0x6b7280 });
  }

  return embeds;
}

function embedSize(e: DiscordEmbed): number {
  return (
    (e.title?.length ?? 0) +
    (e.description?.length ?? 0) +
    (e.footer?.text.length ?? 0) +
    (e.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0)
  );
}

/** Split embeds into messages that fit Discord's per-message limits. */
export function batchEmbeds(embeds: DiscordEmbed[]): DiscordEmbed[][] {
  const batches: DiscordEmbed[][] = [];
  let current: DiscordEmbed[] = [];
  let size = 0;
  for (const e of embeds) {
    const s = embedSize(e);
    if (current.length && (current.length >= MESSAGE_EMBED_LIMIT || size + s > MESSAGE_CHAR_LIMIT)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(e);
    size += s;
  }
  if (current.length) batches.push(current);
  return batches;
}

/** Plain-text version for --dry-run in a terminal. */
export function renderDigestText(embeds: DiscordEmbed[]): string {
  return embeds
    .map((e) =>
      [
        e.title ? `## ${e.title}` : "",
        e.description ?? "",
        ...(e.fields ?? []).map((f) => `- ${f.name}: ${f.value.replace(/\n/g, " ")}`),
        e.footer ? `(${e.footer.text})` : "",
      ]
        .filter(Boolean)
        .join("\n")
    )
    .join("\n\n");
}
