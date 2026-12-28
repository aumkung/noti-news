export async function pushLineText(params: {
  token: string;
  to: string;
  text: string;
}): Promise<void> {
  const safeText =
    params.text.length > 4900 ? params.text.slice(0, 4897) + "..." : params.text;

  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      to: params.to,
      messages: [{ type: "text", text: safeText }],
    }),
  });

  if (!res.ok) {
    throw new Error(`LINE push failed (${res.status}): ${await res.text()}`);
  }
}
