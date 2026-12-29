// Test delivery without Gemini or news. Usage:
//   TEST_CHANNELS=discord|line|both  [TEST_MESSAGE="..."]  tsx src/test-send.ts
import { postDiscordEmbeds } from "./discord.js";
import { sendLine } from "./line.js";

const channels = (process.env.TEST_CHANNELS || "both").toLowerCase();
const wantDiscord = channels === "discord" || channels === "both";
const wantLine = channels === "line" || channels === "both";
const now = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
const message = process.env.TEST_MESSAGE?.trim() || `🧪 ทดสอบส่งข้อความจาก noti-news (${now})`;

let failed = false;
const ok = (msg: string) => console.log(`✅ ${msg}`);
const bad = (msg: string) => {
  console.log(`❌ ${msg}`);
  failed = true;
};

async function lineGet(token: string, path: string): Promise<{ status: number; body: string }> {
  const res = await fetch(`https://api.line.me${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.text() };
}

async function testDiscord() {
  console.log("\n=== Discord ===");
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return bad("DISCORD_WEBHOOK_URL ไม่ได้ตั้งไว้ใน GitHub secrets");
  ok("มี DISCORD_WEBHOOK_URL");
  try {
    await postDiscordEmbeds(url, [[{ title: "🧪 Test", description: message, color: 0x22c55e }]]);
    ok("ส่ง Discord สำเร็จ ดูในช่องที่ตั้ง webhook ไว้");
  } catch (err) {
    bad(`ส่ง Discord ไม่ได้: ${(err as Error).message}`);
  }
}

async function testLine() {
  console.log("\n=== LINE ===");
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const rawTo = process.env.LINE_TARGET_ID?.trim();
  const to = rawTo && rawTo.toLowerCase() !== "broadcast" ? rawTo : undefined;
  if (!token) return bad("LINE_CHANNEL_ACCESS_TOKEN ไม่ได้ตั้งไว้ใน GitHub secrets (ข่าวเช้าจะข้าม LINE เงียบๆ)");
  ok("มี LINE_CHANNEL_ACCESS_TOKEN");

  // 1. Token valid? Which OA?
  const info = await lineGet(token, "/v2/bot/info");
  if (info.status !== 200) return bad(`token ใช้ไม่ได้ (${info.status}): ${info.body}`);
  const bot = JSON.parse(info.body) as { displayName?: string; basicId?: string; userId?: string };
  ok(`token ถูก: OA "${bot.displayName}" (${bot.basicId})`);

  // 2. Quota
  const quota = await lineGet(token, "/v2/bot/message/quota");
  const used = await lineGet(token, "/v2/bot/message/quota/consumption");
  if (quota.status === 200 && used.status === 200) {
    const q = JSON.parse(quota.body) as { type: string; value?: number };
    const u = JSON.parse(used.body) as { totalUsage: number };
    const left = q.type === "limited" && q.value !== undefined ? q.value - u.totalUsage : "ไม่จำกัด";
    console.log(`   โควตาเดือนนี้: ใช้ไป ${u.totalUsage} / ${q.value ?? "ไม่จำกัด"} (เหลือ ${left})`);
    if (typeof left === "number" && left <= 0) bad("โควตาหมดแล้ว LINE จะไม่ส่งเพิ่มเดือนนี้");
  }

  // 3. Who receives?
  if (to) {
    console.log(`   โหมด: push หา LINE_TARGET_ID (${to.slice(0, 5)}…)`);
    if (!/^[UCR][0-9a-f]{32}$/.test(to)) bad("LINE_TARGET_ID รูปแบบไม่ถูก ต้องขึ้นต้นด้วย U/C/R ตามด้วย 32 ตัว");
  } else {
    console.log("   โหมด: broadcast หาเพื่อนทุกคนของ OA");
    const d = new Date(Date.now() - 2 * 86400000);
    const date = d.toISOString().slice(0, 10).replace(/-/g, "");
    const fol = await lineGet(token, `/v2/bot/insight/followers?date=${date}`);
    if (fol.status === 200) {
      const f = JSON.parse(fol.body) as { status: string; followers?: number; blocks?: number };
      if (f.status === "ready") {
        console.log(`   เพื่อนของ OA (${date}): ${f.followers ?? 0} คน, บล็อก ${f.blocks ?? 0}`);
        if (!f.followers) bad("OA ยังไม่มีเพื่อน broadcast จะไม่ถึงใคร (เพิ่มเพื่อนก่อน หรือใช้ LINE_TARGET_ID)");
      } else {
        console.log(`   ยังไม่มีสถิติเพื่อน (${f.status}) ถ้าเพิ่งเพิ่มเพื่อน ให้ลองใส่ LINE_TARGET_ID แทน`);
      }
    }
  }

  // 4. Send text, then a small Flex to prove Flex works too.
  try {
    await sendLine({ token, to, messages: [message] });
    ok(`ส่งข้อความธรรมดาสำเร็จ (${to ? "push" : "broadcast"})`);
  } catch (err) {
    return bad(`ส่งข้อความไม่ได้: ${(err as Error).message}`);
  }
  try {
    await sendLine({
      token,
      to,
      messages: [
        {
          type: "flex",
          altText: "🧪 ทดสอบ Flex",
          contents: {
            type: "bubble",
            header: {
              type: "box",
              layout: "vertical",
              backgroundColor: "#16A34A",
              contents: [{ type: "text", text: "🧪 ทดสอบ Flex", color: "#FFFFFF", weight: "bold" }],
            },
            body: { type: "box", layout: "vertical", contents: [{ type: "text", text: message, wrap: true }] },
          },
        },
      ],
    });
    ok("ส่ง Flex สำเร็จ");
  } catch (err) {
    bad(`ส่ง Flex ไม่ได้: ${(err as Error).message}`);
  }
  console.log("   ถ้า API บอกสำเร็จแต่ไม่เห็นข้อความ: เช็กว่าเพิ่ม OA เป็นเพื่อนแล้วและไม่ได้บล็อก");
}

async function main() {
  if (!wantDiscord && !wantLine) throw new Error(`TEST_CHANNELS ต้องเป็น discord, line หรือ both (ได้ "${channels}")`);
  if (wantDiscord) await testDiscord();
  if (wantLine) await testLine();
  console.log(failed ? "\nผลรวม: มีบางอย่างไม่ผ่าน ❌" : "\nผลรวม: ผ่านทั้งหมด ✅");
}

main()
  .then(() => process.exit(failed ? 1 : 0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
