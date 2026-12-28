import { filterAndCapNews, loadSeenUrls, saveSeenUrls } from "./dedup.js";
import { fetchAllNews, fetchMarkets, loadSourcesConfig } from "./ingest.js";
import { pushLineText } from "./line.js";
import { renderLineDigest } from "./render-line.js";
import { summarizeWithGemini } from "./summarize.js";

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) throw new Error("Missing GEMINI_API_KEY");

  const config = loadSourcesConfig();
  const seen = loadSeenUrls();

  const [rawNews, markets] = await Promise.all([
    fetchAllNews(config),
    fetchMarkets(),
  ]);

  const candidates = filterAndCapNews(rawNews, seen, config.maxItemsPerCategory);
  const digest = await summarizeWithGemini({
    apiKey: geminiKey,
    candidates,
    maxPerCategory: config.maxItemsPerCategory,
  });

  const message = renderLineDigest(digest, markets);

  if (isDryRun) {
    console.log("=== DRY RUN OUTPUT ===\n");
    console.log(message);
    return;
  }

  const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const lineTargetId = process.env.LINE_TARGET_ID;
  if (!lineToken || !lineTargetId) {
    throw new Error("Missing LINE_CHANNEL_ACCESS_TOKEN or LINE_TARGET_ID");
  }

  await pushLineText({ token: lineToken, to: lineTargetId, text: message });

  for (const item of digest.items) {
    seen.add(item.source_url);
  }
  saveSeenUrls(seen);
  console.log(`Sent digest with ${digest.items.length} news items.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
