import crypto from "node:crypto";

const MAX_LEN = 2000;

export function splitMessage(text: string, max = MAX_LEN): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    const piece = line.length > max ? line.slice(0, max - 3) + "..." : line;
    if (current && current.length + piece.length + 1 > max) {
      chunks.push(current);
      current = piece;
    } else {
      current = current ? `${current}\n${piece}` : piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function postDiscordEmbeds(
  webhookUrl: string,
  batches: object[][]
): Promise<void> {
  for (const embeds of batches) {
    await postEmbedsSafely(webhookUrl, embeds);
  }
}

async function sendEmbeds(webhookUrl: string, embeds: object[]): Promise<Response> {
  return fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds, allowed_mentions: { parse: [] } }),
  });
}

/** Tries the batch; on 413/400 sends embeds one by one; a single bad embed falls back to plain text. */
async function postEmbedsSafely(webhookUrl: string, embeds: object[]): Promise<void> {
  const res = await sendEmbeds(webhookUrl, embeds);
  if (res.ok) return;
  const detail = await res.text();
  if (res.status !== 413 && res.status !== 400) {
    throw new Error(`Discord webhook failed (${res.status}): ${detail}`);
  }
  console.warn(
    `[WARN] Discord rejected ${embeds.length} embeds (${res.status}, ${JSON.stringify(embeds).length} chars): ${detail}`
  );

  if (embeds.length > 1) {
    for (const e of embeds) await postEmbedsSafely(webhookUrl, [e]);
    return;
  }

  const e = embeds[0] as { title?: string; description?: string; fields?: { name: string; value: string }[] };
  const textVersion = [
    e.title ? `**${e.title}**` : "",
    e.description ?? "",
    ...(e.fields ?? []).map((f) => `${f.name}: ${f.value}`),
  ]
    .filter(Boolean)
    .join("\n");
  await postDiscordWebhook(webhookUrl, textVersion);
}

export async function postDiscordWebhook(webhookUrl: string, text: string): Promise<void> {
  for (const chunk of splitMessage(text)) {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: chunk, flags: 4 }), // 4 = no link embeds
    });
    if (!res.ok) {
      throw new Error(`Discord webhook failed (${res.status}): ${await res.text()}`);
    }
  }
}

export function verifyDiscordSignature(
  rawBody: string,
  signatureHex: string | null,
  timestamp: string | null,
  publicKeyHex: string
): boolean {
  if (!signatureHex || !timestamp) return false;
  try {
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const key = crypto.createPublicKey({
      key: Buffer.concat([spkiPrefix, Buffer.from(publicKeyHex, "hex")]),
      format: "der",
      type: "spki",
    });
    return crypto.verify(null, Buffer.from(timestamp + rawBody), key, Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}

export async function editOriginalResponse(
  appId: string,
  interactionToken: string,
  text: string
): Promise<void> {
  const chunks = splitMessage(text);
  const base = `https://discord.com/api/v10/webhooks/${appId}/${interactionToken}`;

  const first = await fetch(`${base}/messages/@original`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: chunks[0] ?? "-", flags: 4 }),
  });
  if (!first.ok) throw new Error(`Discord edit failed (${first.status}): ${await first.text()}`);

  for (const chunk of chunks.slice(1)) {
    await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: chunk, flags: 4 }),
    });
  }
}
