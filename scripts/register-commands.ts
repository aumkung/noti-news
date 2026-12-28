// One-time: registers the /news slash command. Run: npm run register-commands
const appId = process.env.DISCORD_APP_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;
if (!appId || !botToken) throw new Error("Missing DISCORD_APP_ID or DISCORD_BOT_TOKEN");

const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: "PUT",
  headers: { "Content-Type": "application/json", Authorization: `Bot ${botToken}` },
  body: JSON.stringify([
    {
      name: "news",
      description: "สรุปข่าววันนี้",
      options: [
        { type: 3, name: "topic", description: "หัวข้อ เช่น ai, security, hardware", required: false },
      ],
    },
  ]),
});

console.log(res.status, await res.text());
if (!res.ok) process.exit(1);
