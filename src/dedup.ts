import fs from "node:fs";
import type { Category, RawNewsItem } from "./types.js";

const STATE_PATH = "state/seen-urls.json";

export function loadSeenUrls(): Set<string> {
  if (!fs.existsSync(STATE_PATH)) return new Set();
  const arr = JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) as string[];
  return new Set(arr);
}

export function saveSeenUrls(seen: Set<string>): void {
  const trimmed = Array.from(seen).slice(-1000);
  fs.mkdirSync("state", { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(trimmed, null, 2) + "\n", "utf8");
}

export function filterAndCapNews(
  items: RawNewsItem[],
  seen: Set<string>,
  maxPerCategory: number,
  categoryLimits: Partial<Record<Category, number>> = {}
): RawNewsItem[] {
  // Group fresh items by category, then by source.
  const byCategory = new Map<Category, Map<string, RawNewsItem[]>>();
  const batchUrls = new Set<string>();

  for (const item of items) {
    if (seen.has(item.url) || batchUrls.has(item.url)) continue;
    batchUrls.add(item.url);

    const bySource = byCategory.get(item.category) ?? new Map<string, RawNewsItem[]>();
    const list = bySource.get(item.source) ?? [];
    list.push(item);
    bySource.set(item.source, list);
    byCategory.set(item.category, bySource);
  }

  // Take items round-robin across sources so no single feed fills the category.
  // Extra room lets Gemini find the same story from several outlets and merge it.
    const result: RawNewsItem[] = [];
  for (const [category, bySource] of byCategory.entries()) {
    const cap = (categoryLimits[category] ?? maxPerCategory) * 5;
    const queues = Array.from(bySource.values());
    let taken = 0;
    for (let round = 0; taken < cap && queues.some((q) => q.length > round); round++) {
      for (const q of queues) {
        if (taken >= cap) break;
        if (q[round]) {
          result.push(q[round]);
          taken++;
        }
      }
    }
  }
  return result;
}
