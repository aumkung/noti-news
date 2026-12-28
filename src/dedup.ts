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
  maxPerCategory: number
): RawNewsItem[] {
  const byCategory = new Map<Category, RawNewsItem[]>();
  const batchUrls = new Set<string>();

  for (const item of items) {
    if (seen.has(item.url) || batchUrls.has(item.url)) continue;
    batchUrls.add(item.url);

    const list = byCategory.get(item.category) ?? [];
    if (list.length < maxPerCategory * 3) {
      list.push(item);
      byCategory.set(item.category, list);
    }
  }

  return Array.from(byCategory.values()).flat();
}
