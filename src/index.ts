import { filterAndCapNews, loadSeenUrls, saveSeenUrls } from "./dedup.js";
import { fetchAllNews, fetchMarkets, loadSourcesConfig } from "./ingest.js";
import { postDiscordEmbeds } from "./discord.js";
import { batchEmbeds, renderDigestText, renderDiscordDigest } from "./render-discord.js";
import { renderLineFlex, renderLineMessages, sendLine } from "./line.js";
import { summarizeWithGemini } from "./summarize.js";

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) throw new Error("Missing GEMINI_API_KEY");

  const config = loadSourcesConfig();
  // IGNORE_SEEN=true: resend stories already sent (for testing). Still records what it sends.
  const ignoreSeen = process.env.IGNORE_SEEN === "true" || process.argv.includes("--ignore-seen");
  const seen = loadSeenUrls();
  if (ignoreSeen) console.log("IGNORE_SEEN is on: stories sent before can be sent again.");

  const [rawNews, markets] = await Promise.all([
    fetchAllNews(config),
    fetchMarkets(),
  ]);

  const candidates = filterAndCapNews(
    rawNews,
    ignoreSeen ? new Set<string>() : seen,
    config.maxItemsPerCategory,
    config.categoryLimits
  );
  console.log(
    `Fetched ${rawNews.length} items, ${candidates.length} candidates from ${
      new Set(candidates.map((c) => c.source)).size
    } sources.`
  );

  const digest = await summarizeWithGemini({
    apiKey: geminiKey,
    candidates,
    maxPerCategory: config.maxItemsPerCategory,
    categoryLimits: config.categoryLimits as Record<string, number> | undefined,
  });

  const count = (list: { category: string }[]) =>
    Object.entries(list.reduce<Record<string, number>>((a, x) => ((a[x.category] = (a[x.category] ?? 0) + 1), a), {}))
      .map(([k, v]) => `${k}=${v}`)
      .join(" ");
  console.log(`Candidates per category: ${count(candidates)}`);
  console.log(`Stories per category:    ${count(digest.items)}`);

  const embeds = renderDiscordDigest(digest, markets, candidates);
  const lineFlex = renderLineFlex(digest, markets, candidates);
  const lineMessages = renderLineMessages(digest, markets, candidates);

  if (isDryRun) {
    console.log("=== DRY RUN: DISCORD ===\n");
    console.log(renderDigestText(embeds));
    console.log("\n=== DRY RUN: LINE ===\n");
    console.log(lineMessages.join("\n\n--- next bubble ---\n\n"));
    console.log("\n=== DRY RUN: LINE FLEX (paste into https://developers.line.biz/flex-simulator/) ===\n");
    console.log(JSON.stringify((lineFlex as { contents: unknown }).contents));
    return;
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const rawLineTo = process.env.LINE_TARGET_ID?.trim();
  const lineTo = rawLineTo && rawLineTo.toLowerCase() !== "broadcast" ? rawLineTo : undefined;
  if (!webhookUrl && !lineToken) {
    throw new Error("Set DISCORD_WEBHOOK_URL and/or LINE_CHANNEL_ACCESS_TOKEN");
  }

  if (!webhookUrl) console.warn("[WARN] DISCORD_WEBHOOK_URL not set: skipping Discord");
  if (!lineToken) console.warn("[WARN] LINE_CHANNEL_ACCESS_TOKEN not set: skipping LINE");

  // Send to every channel; one failing must not block the other.
  const sent: string[] = [];
  const errors: unknown[] = [];
  if (webhookUrl) {
    try {
      await postDiscordEmbeds(webhookUrl, batchEmbeds(embeds));
      sent.push("Discord");
    } catch (err) {
      errors.push(err);
    }
  }
  if (lineToken && lineTo && !/^[UCR][0-9a-f]{32}$/.test(lineTo)) {
    errors.push(
      new Error(
        `LINE_TARGET_ID "${lineTo.slice(0, 6)}..." is not a LINE userId/groupId/roomId. ` +
          `It must be U/C/R + 32 hex characters (LINE Developers -> Basic settings -> Your user ID). ` +
          `The @basic ID and the display name do not work. Skipped LINE.`
      )
    );
  } else if (lineToken) {
    try {
      const mode = lineTo ? "LINE push" : "LINE broadcast";
      try {
        await sendLine({ token: lineToken, to: lineTo, messages: [lineFlex] });
        sent.push(`${mode} (flex)`);
      } catch (flexErr) {
        // Only a rejected layout (400) falls back; auth or quota errors would fail again.
        if (!String(flexErr).includes("(400)")) throw flexErr;
        console.warn("[WARN] LINE Flex rejected, sending plain text:", (flexErr as Error).message);
        await sendLine({ token: lineToken, to: lineTo, messages: lineMessages });
        sent.push(`${mode} (text)`);
      }
    } catch (err) {
      errors.push(err);
    }
  }
  if (sent.length === 0) throw errors[0];

  for (const item of digest.items) {
    for (const url of item.source_urls) seen.add(url);
  }
  saveSeenUrls(seen);
  console.log(`Sent digest with ${digest.items.length} stories to ${sent.join(", ")}.`);
  if (errors.length) {
    for (const err of errors) console.error(err);
    process.exitCode = 1; // mark the run red, but seen-urls is already saved
  }
}

// Exit on purpose: leftover sockets/timers (feeds, keep-alive, SDK) can keep Node alive for minutes.
main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
