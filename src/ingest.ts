import fs from "node:fs";
import Parser from "rss-parser";
import type { Category, MarketSnapshot, RawNewsItem } from "./types.js";

interface FeedConfig {
  category: Category;
  name: string;
  url: string;
}

interface SourcesConfig {
  maxItemsPerCategory: number;
  /** Optional per-category override of maxItemsPerCategory. */
  categoryLimits?: Partial<Record<Category, number>>;
  feeds: FeedConfig[];
}

const USER_AGENT = "Mozilla/5.0 (compatible; noti-news RSS reader)";
const parser = new Parser({ timeout: 12000, headers: { "User-Agent": USER_AGENT } });

export function loadSourcesConfig(): SourcesConfig {
  return JSON.parse(fs.readFileSync("config/sources.json", "utf8"));
}

export async function fetchAllNews(
  config: SourcesConfig,
  timeoutMs = 12000
): Promise<RawNewsItem[]> {
  const feedParser = timeoutMs === 12000 ? parser : new Parser({ timeout: timeoutMs, headers: { "User-Agent": USER_AGENT } });
  // 72h window: seen-urls already stops repeats, and quiet days (weekends, holidays) still fill up.
  const cutoffMs = Date.now() - 72 * 60 * 60 * 1000;
  const results: RawNewsItem[] = [];

  await Promise.all(
    config.feeds.map(async (feed) => {
      try {
        const parsed = await feedParser.parseURL(feed.url);
        for (const entry of (parsed.items ?? []).slice(0, 12)) {
          const url = entry.link?.trim();
          const title = entry.title?.trim();
          if (!url || !title) continue;

          const pubDate = entry.isoDate ? Date.parse(entry.isoDate) : Date.now();
          if (!Number.isNaN(pubDate) && pubDate < cutoffMs) continue;

          const snippet = (entry.contentSnippet || entry.content || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 350);

          results.push({
            category: feed.category,
            source: feed.name,
            title,
            url,
            publishedAt: entry.isoDate || new Date().toISOString(),
            snippet,
          });
        }
      } catch (err) {
        console.warn(`[WARN] Feed failed (${feed.name}):`, (err as Error).message);
      }
    })
  );

  return results;
}

export async function fetchMarkets(): Promise<MarketSnapshot[]> {
  const asOfBkk = new Date().toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "short",
    timeStyle: "short",
  });

  const snapshots: MarketSnapshot[] = [];

  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,thb&include_24hr_change=true"
    );
    if (res.ok) {
      const data = (await res.json()) as {
        bitcoin?: { usd?: number; thb?: number; usd_24h_change?: number };
      };
      if (data.bitcoin?.usd) {
        const usd = data.bitcoin.usd.toLocaleString("en-US", { maximumFractionDigits: 0 });
        const thb = data.bitcoin.thb?.toLocaleString("en-US", { maximumFractionDigits: 0 });
        const chg = data.bitcoin.usd_24h_change;
        snapshots.push({
          symbol: "BTC",
          label: "Bitcoin (BTC)",
          priceText: `$${usd}${thb ? ` (~฿${thb})` : ""}`,
          change24h: chg !== undefined ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%` : undefined,
          asOfBkk,
        });
      }
    }
  } catch (err) {
    console.warn("[WARN] BTC fetch failed:", (err as Error).message);
  }

  try {
    const res = await fetch("https://api.gold-api.com/price/XAU");
    if (res.ok) {
      const data = (await res.json()) as { price?: number };
      if (data.price) {
        snapshots.push({
          symbol: "XAU",
          label: "ทองคำ Spot (XAU/USD)",
          priceText: `$${data.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}/oz`,
          asOfBkk,
        });
      }
    }
  } catch (err) {
    console.warn("[WARN] Gold fetch failed:", (err as Error).message);
  }

  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (res.ok) {
      const data = (await res.json()) as { rates?: { THB?: number } };
      if (data.rates?.THB) {
        snapshots.push({
          symbol: "USDTHB",
          label: "USD/THB",
          priceText: `฿${data.rates.THB.toFixed(2)}`,
          asOfBkk,
        });
      }
    }
  } catch (err) {
    console.warn("[WARN] FX fetch failed:", (err as Error).message);
  }

  return snapshots;
}
