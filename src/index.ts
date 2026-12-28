import { filterAndCapNews, loadSeenUrls, saveSeenUrls } from "./dedup.js";
import { fetchAllNews, fetchMarkets, loadSourcesConfig } from "./ingest.js";
import { postDiscordEmbeds } from "./discord.js";
import { batchEmbeds, renderDigestText, renderDiscordDigest } from "./render-discord.js";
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
  console.log(
    `Fetched ${rawNews.length} items, ${candidates.length} candidates from ${
      new Set(candidates.map((c) => c.source)).size
    } sources.`
  );

  const digest = await summarizeWithGemini({
    apiKey: geminiKey,
    candidates,
    maxPerCategory: config.maxItemsPerCategory,
  });

  const embeds = renderDiscordDigest(digest, markets, candidates);

  if (isDryRun) {
    console.log("=== DRY RUN OUTPUT ===\n");
    console.log(renderDigestText(embeds));
    return;
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) throw new Error("Missing DISCORD_WEBHOOK_URL");

  await postDiscordEmbeds(webhookUrl, batchEmbeds(embeds));

  for (const item of digest.items) {
    for (const url of item.source_urls) seen.add(url);
  }
  saveSeenUrls(seen);
  console.log(`Sent digest with ${digest.items.length} stories.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
