# noti-news: คู่มือฉบับเต็ม

บอทสรุปข่าวเทคโนโลยีและราคา BTC/ทองคำเป็นภาษาไทย ส่งเข้า Discord ทุกเช้า และถามข่าวได้ด้วยคำสั่ง `/news`

- โค้ด: TypeScript (Node 22, ESM)
- AI: Google Gemini (`@google/genai`)
- ส่งข่าวเช้า: GitHub Actions + Discord Webhook
- ถามตอบ: Vercel Functions + Discord Interactions

---

## สารบัญ

1. [ภาพรวมระบบ](#1-ภาพรวมระบบ)
2. [โครงสร้างไฟล์](#2-โครงสร้างไฟล์)
3. [Environment variables](#3-environment-variables)
4. [ติดตั้งครั้งแรก](#4-ติดตั้งครั้งแรก)
5. [API routes](#5-api-routes)
6. [การเลือกโมเดล Gemini และการลองใหม่](#6-การเลือกโมเดล-gemini-และการลองใหม่)
7. [แหล่งข่าว](#7-แหล่งข่าว)
8. [รันในเครื่อง](#8-รันในเครื่อง)
9. [แก้ปัญหา](#9-แก้ปัญหา)
10. [ความปลอดภัย](#10-ความปลอดภัย)
11. [ทางเลือกอื่น](#11-ทางเลือกอื่น)

---

## 1. ภาพรวมระบบ

มี 2 ส่วนที่แยกกัน และใช้โค้ดดึงข่าวกับเรียก Gemini ร่วมกัน

### 1.1 ข่าวเช้า (GitHub Actions)

```
cron 07:30 (เวลาไทย)
  -> ดึง RSS ทุกแหล่ง (ข่าวใน 36 ชม.ล่าสุด)
  -> ตัดข่าวที่เคยส่งแล้ว (state/seen-urls.json)
  -> ดึงราคา BTC (CoinGecko), ทองคำ (gold-api.com) และ USD/THB (open.er-api.com)
  -> เลือกข่าวแบบสลับแหล่ง (round-robin) หมวดละไม่เกิน N x 5 ข่าว
  -> Gemini รวมข่าวเรื่องเดียวกันจากหลายแหล่งเป็น 1 เรื่อง แล้วสรุป หมวดละไม่เกิน N เรื่อง
     พร้อมภาพรวมของวัน (overview_th)
  -> จัดเป็น Discord embed: 1 กล่องหัว (วันที่ + ภาพรวม + ราคา) และ 1 กล่องต่อหมวด
  -> ส่งเข้า Discord Webhook (แบ่งให้ไม่เกิน 10 embed / 6,000 ตัวอักษรต่อข้อความ)
  -> ส่งเข้า LINE OA (broadcast หรือ push, ข้อความธรรมดา สูงสุด 5 bubble x 5,000 ตัวอักษร)
     ช่องทางหนึ่งพัง อีกช่องทางยังส่งได้
  -> commit state/seen-urls.json กลับเข้า repo
```

Workflow: `.github/workflows/daily-digest.yml`
- ตัวหลัก: cron-job.org กด Run workflow ตอน 07:30 (ดูข้อ 4.3)
- สำรอง: GitHub schedule `17 1 * * *` (UTC) = 08:17 เวลาไทย ข้ามเองถ้าวันนี้ส่งแล้ว
- กด Run เองได้ (`workflow_dispatch`)
- ต้องเปิดสิทธิ์ `contents: write` เพื่อ commit `seen-urls.json`

### 1.2 ถามตอบ `/news` (Vercel)

```
ผู้ใช้พิมพ์ /news topic:ai
  -> Discord POST /api/discord (มีลายเซ็น Ed25519)
  -> ตรวจลายเซ็นด้วย DISCORD_PUBLIC_KEY
  -> ตอบ type 5 ทันที (Discord ขึ้น "กำลังคิด...")
  -> งานต่อเบื้องหลัง (waitUntil):
       ดึง RSS -> Gemini ตอบตามคำถาม -> แก้ข้อความเดิมใน Discord
```

ทั้งหมดต้องเสร็จใน 60 วินาที (ลิมิตของ Vercel) โค้ดจึงตั้งงบเวลาไว้ 50 วินาที

---

## 2. โครงสร้างไฟล์

```
.github/workflows/daily-digest.yml  ตั้งเวลาส่งข่าวเช้า
api/
  discord.ts       POST /api/discord   รับคำสั่ง /news จาก Discord
  health.ts        GET  /api/health    เช็กสถานะ
  openapi.ts       GET  /api/openapi   OpenAPI spec (JSON)
  docs.ts          GET  /api/docs      หน้า Swagger UI
config/sources.json                    รายการ RSS และจำนวนข่าวต่อหมวด
docs/
  README.md                            ไฟล์นี้
  option-raspberry-pi.md               ไอเดียย้ายไปรันบน Pi 4
scripts/register-commands.ts           ลงทะเบียนคำสั่ง /news กับ Discord
register-commands.bat                  ตัวช่วยรันข้างบนบน Windows
src/
  index.ts         จุดเริ่มของข่าวเช้า
  ingest.ts        ดึง RSS และราคาตลาด
  dedup.ts         กันข่าวซ้ำ, จำกัดจำนวนต่อหมวด
  summarize.ts     ให้ Gemini สรุปข่าวเช้า (ตอบเป็น JSON ตาม schema)
  chat.ts          ให้ Gemini ตอบคำถาม /news
  gemini.ts        เรียก Gemini พร้อมลองใหม่และสลับโมเดล
  render-discord.ts จัดข่าวเป็น Discord embed (สีตามหมวด) และแบ่งข้อความตามลิมิต
  line.ts          จัดข้อความ LINE และส่ง broadcast/push
  discord.ts       ส่ง Webhook, ตรวจลายเซ็น, แก้ข้อความ interaction
  types.ts         ชนิดข้อมูลและ zod schema
state/seen-urls.json                   URL ที่ส่งแล้ว (เก็บล่าสุด 1,000 รายการ)
vercel.json                            ตั้ง maxDuration 60s และรวม config/ เข้า function
```

---

## 3. Environment variables

| ชื่อ | ใช้ที่ | จำเป็น | ได้มาจาก |
|---|---|---|---|
| `GEMINI_API_KEY` | GitHub, Vercel | ใช่ | [Google AI Studio](https://aistudio.google.com/apikey) |
| `DISCORD_WEBHOOK_URL` | GitHub | อย่างน้อย 1 ช่องทาง | Discord: ตั้งค่าช่อง -> Integrations -> Webhooks -> Copy URL |
| `LINE_CHANNEL_ACCESS_TOKEN` | GitHub | อย่างน้อย 1 ช่องทาง | LINE Developers -> Messaging API -> Channel access token (long-lived) |
| `LINE_TARGET_ID` | GitHub | ไม่ | ใส่ = push หา user/group นี้คนเดียว, ไม่ใส่ = broadcast หาเพื่อนทุกคนของ OA |
| `DISCORD_PUBLIC_KEY` | Vercel | ใช่ | Developer Portal -> General Information |
| `DISCORD_APP_ID` | Vercel, เครื่องตัวเอง | ใช่ | Developer Portal -> General Information (Application ID) |
| `DISCORD_BOT_TOKEN` | เครื่องตัวเองเท่านั้น | ตอนลงทะเบียนคำสั่ง | Developer Portal -> Bot -> Reset Token |
| `GEMINI_MODELS` | GitHub | ไม่ | ลำดับโมเดลของข่าวเช้า คั่นด้วย `,` |
| `GEMINI_CHAT_MODELS` | Vercel | ไม่ | ลำดับโมเดลของ `/news` คั่นด้วย `,` |

หมายเหตุ
- GitHub: Settings -> Secrets and variables -> Actions -> **Repository secrets**
- Vercel: Project -> Settings -> Environment Variables แก้แล้วต้อง **Redeploy**
- ถ้าจะใช้ `GEMINI_MODELS` ใน Actions ต้องเพิ่มบรรทัดนี้ใน `env:` ของ workflow ด้วย

---

## 4. ติดตั้งครั้งแรก

### 4.1 ข่าวเช้า

1. สร้าง Webhook ในช่อง Discord แล้วคัดลอก URL
2. ใส่ `GEMINI_API_KEY` และ `DISCORD_WEBHOOK_URL` ใน GitHub Repository secrets
3. Settings -> Actions -> General
   - Actions permissions: **Allow all actions**
   - Workflow permissions: **Read and write permissions**
4. Actions -> **Daily Tech & Market Digest** -> **Run workflow** เพื่อลอง

### 4.2 คำสั่ง `/news`

1. [Discord Developer Portal](https://discord.com/developers/applications) -> New Application
2. เก็บ Application ID และ Public Key
3. เมนู Bot -> Reset Token -> เก็บ Bot Token
4. Vercel -> Add New -> Project -> Import repo นี้
   - Framework Preset: **Other**
   - Build Command / Output Directory: ว่าง
   - ใส่ env: `GEMINI_API_KEY`, `DISCORD_PUBLIC_KEY`, `DISCORD_APP_ID`
   - Deploy
5. เปิด `https://<project>.vercel.app/api/health` ต้องได้ `"ok": true`
6. Developer Portal -> General Information -> Interactions Endpoint URL
   = `https://<project>.vercel.app/api/discord` -> Save
   (Discord จะส่ง PING มาเช็ก ถ้า Save ผ่านแปลว่า Public Key ถูก)
7. ลงทะเบียนคำสั่ง: ดับเบิลคลิก `register-commands.bat` แล้ววาง Bot Token
   (หรือรัน `npm run register-commands` โดยตั้ง `DISCORD_APP_ID` และ `DISCORD_BOT_TOKEN`)
8. เชิญบอทเข้าเซิร์ฟเวอร์ด้วย scope `bot` และ `applications.commands`
   `https://discord.com/oauth2/authorize?client_id=<APP_ID>&scope=bot+applications.commands&permissions=2048`
9. ใน Discord กด Ctrl+R แล้วพิมพ์ `/news` เลือกจากรายการ -> ใส่ `topic`

### 4.3 ตั้งเวลาให้ตรงด้วย cron-job.org

GitHub schedule มักช้าหรือข้ามรอบ จึงใช้ cron-job.org กด Run workflow แทนตอน 07:30
GitHub schedule 08:17 ยังอยู่เป็นรอบสำรอง และจะข้ามเองถ้าวันนี้ส่งไปแล้ว

1. สร้าง token: GitHub -> Settings -> Developer settings -> Fine-grained tokens -> Generate
   - Repository access: Only select -> `noti-news`
   - Permissions -> Actions: **Read and write**
   - Expiration: ตั้งตามต้องการ (หมดอายุแล้วต้องสร้างใหม่)
2. cron-job.org -> Create cronjob
   - URL: `https://api.github.com/repos/aumkung/noti-news/actions/workflows/daily-digest.yml/dispatches`
   - Schedule: Every day 07:30, Time zone `Asia/Bangkok`
   - Advanced -> Request method: `POST`
   - Headers:
     - `Authorization: Bearer <TOKEN>`
     - `Accept: application/vnd.github+json`
     - `Content-Type: application/json`
     - `User-Agent: cron-job.org`
   - Request body: `{"ref":"main"}`
3. กด Test run ต้องได้ `204` แล้วดู Actions จะมีรอบใหม่
---

## 5. API routes

ดูและลองได้ที่ `https://<project>.vercel.app/api/docs` (Swagger UI)

### `GET /api/health`

เช็กว่า server ทำงาน และใส่ env ครบ ไม่แสดงค่าจริงของ env

| Query | ความหมาย |
|---|---|
| `gemini=1` | เช็ก key และโมเดลแรกของ `GEMINI_CHAT_MODELS` ด้วย (เรียกข้อมูลโมเดล ไม่เสีย token) |

| Status | ความหมาย |
|---|---|
| `200` | ผ่านทั้งหมด |
| `503` | env ขาด หรือ Gemini เรียกไม่ได้ |

ตัวอย่าง

```json
{
  "ok": true,
  "time": "2026-12-28T11:30:00.000Z",
  "commit": "01f7b2b",
  "region": "iad1",
  "env": { "GEMINI_API_KEY": true, "DISCORD_PUBLIC_KEY": true, "DISCORD_APP_ID": true },
  "gemini": { "ok": true, "model": "gemini-3.5-flash-lite", "ms": 210 },
  "ms": 215
}
```

`commit` ใช้ดูว่า Vercel ใช้โค้ดรุ่นไหนอยู่

### `POST /api/discord`

Discord เรียกเท่านั้น ทุก request ต้องมี header `x-signature-ed25519` และ `x-signature-timestamp`

| Interaction | ตอบ |
|---|---|
| `type: 1` (PING) | `{ "type": 1 }` |
| `type: 2`, คำสั่ง `news` | `{ "type": 5 }` แล้วแก้ข้อความตามมาภายหลัง |
| คำสั่งอื่น | `{ "type": 4, "data": { "content": "ไม่รู้จักคำสั่งนี้" } }` |

| Status | ความหมาย |
|---|---|
| `200` | รับแล้ว |
| `401` | ลายเซ็นไม่ถูก (เรียกจาก Swagger/เบราว์เซอร์จะได้อันนี้เสมอ = route ยังทำงาน) |
| `500` | env ขาด |

คำสั่ง `/news`
- `topic` (ไม่บังคับ): เช่น `ai`, `security`, `hardware`
- ไม่ใส่ topic = สรุปข่าวเด่นวันนี้

### `GET /api/openapi`

OpenAPI 3.0 spec (JSON) ที่หน้า Swagger ใช้

### `GET /api/docs`

หน้า Swagger UI (โหลด swagger-ui จาก unpkg)

---

## 6. การเลือกโมเดล Gemini และการลองใหม่

โค้ดอยู่ที่ `src/gemini.ts` ทุกการเรียกผ่าน `generateWithRetry()`

| | ข่าวเช้า | `/news` |
|---|---|---|
| ลำดับโมเดล (ค่าเริ่มต้น) | `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite` | `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`, `gemini-2.5-flash-lite` |
| เปลี่ยนด้วย env | `GEMINI_MODELS` | `GEMINI_CHAT_MODELS` |
| รอก่อนลองแต่ละครั้ง | 0, 5, 15 วินาที | 0, 1.5 วินาที |
| timeout ต่อครั้ง | 30 วินาที | 12 วินาที (ไม่เกินเวลาที่เหลือ) |
| งบเวลารวม | ไม่จำกัด | 50 วินาที |
| timeout RSS ต่อแหล่ง | 12 วินาที | 8 วินาที |

กติกา
- `400` / `401` / `403`: หยุดทันที (key หรือ request ผิด ลองใหม่ไม่ช่วย)
- `404`: ข้ามไปโมเดลถัดไปทันที (โมเดลไม่มีหรือเลิกใช้)
- `429` / `5xx` / timeout / เน็ตหลุด: ลองใหม่ แล้วค่อยสลับโมเดล
- `/news` ถ้าหมดงบเวลา จะตอบ "ขออภัย เกิดข้อผิดพลาด" แทนการค้าง

ข่าวเช้ามีการตรวจผลลัพธ์ด้วย zod และทิ้งข่าวที่ `source_url` ไม่อยู่ในรายการที่ดึงมา (กัน AI แต่งลิงก์)

---

## 7. แหล่งข่าว

แก้ที่ `config/sources.json`

```json
{
  "maxItemsPerCategory": 4,
  "feeds": [
    { "category": "ai", "name": "ชื่อแหล่ง", "url": "https://.../feed" }
  ]
}
```

หมวดที่ใช้ได้ (ต้องตรงกับ `src/types.ts`): `it`, `it_hardware`, `software_dev`, `security`, `ai`, `ai_dev_tools`, `economy`, `stocks`, `crypto`, `startup`, `world`

`categoryLimits` ใน `config/sources.json` ใช้ตั้งจำนวนเรื่องต่อหมวดแยกจาก `maxItemsPerCategory` (ตอนนี้ economy 3, stocks 3, crypto 2, startup 2, world 2)

ข่าวหุ้น/คริปโต/เศรษฐกิจ: Gemini ถูกสั่งให้สรุปเฉพาะข้อเท็จจริง ไม่แนะนำซื้อขาย และมีข้อความ "ไม่ใช่คำแนะนำการลงทุน" ท้ายข่าว

ถ้าจะเพิ่มหมวดใหม่ ต้องแก้ 3 ที่:
1. `CategoryEnum` ใน `src/types.ts` (Gemini schema ใน `src/summarize.ts` อ่านจากที่นี่เอง)
2. `CATEGORIES` ใน `src/render-discord.ts` (ชื่อ, emoji, สี, ลำดับ)
3. `CATEGORIES` และ `CATEGORY_COLORS` ใน `src/line.ts`

LINE Flex แสดงได้สูงสุด 12 การ์ด (หน้าปก + 11 หมวด) ถ้าเพิ่มหมวดเกินนี้ ต้องรวมหมวดหรือเปลี่ยนเป็นหลายข้อความ

แหล่งที่ล่มหรือบล็อก (เช่น 403, 429) ระบบจะข้ามเองและเขียน `[WARN] Feed failed` ใน log

---

## 8. รันในเครื่อง

```powershell
npm.cmd install

# ดูข้อความข่าวเช้า ไม่ส่งจริง และไม่บันทึก seen-urls
$env:GEMINI_API_KEY="..."
npm.cmd run dry-run

# ส่งจริงเข้า Discord
$env:DISCORD_WEBHOOK_URL="..."
npm.cmd start

# ตรวจชนิดข้อมูล
npx.cmd tsc --noEmit
```

บน Windows ใช้ `npm.cmd` / `npx.cmd` ถ้า PowerShell บล็อก script

---

## 9. แก้ปัญหา

| อาการ | สาเหตุ | แก้ |
|---|---|---|
| `Missing GEMINI_API_KEY` ใน Actions | ไม่ได้ใส่ secret หรือใส่ผิดที่ | ใส่ใน **Repository secrets** ชื่อตรงตัว |
| `Missing DISCORD_WEBHOOK_URL` | ยังไม่ได้ใส่ secret | ใส่ใน GitHub secrets |
| Gemini `503` ทุกโมเดล | Google คนใช้เยอะชั่วคราว | รอแล้ว Run ใหม่ |
| Gemini `404` | โมเดลเลิกใช้ | เปลี่ยนลำดับด้วย `GEMINI_MODELS` / `GEMINI_CHAT_MODELS` |
| Actions push `seen-urls` ไม่ได้ | ไม่มีสิทธิ์เขียน | Workflow permissions -> Read and write |
| พิมพ์แล้วไม่เห็น `/news` | ยังไม่ลงทะเบียน หรือบอทไม่อยู่ในเซิร์ฟเวอร์ | รัน `register-commands.bat` และเชิญบอทด้วย `applications.commands` |
| `register-commands` ได้ `401` | Bot Token ผิด (มักเผลอวาง Public Key) | Bot -> Reset Token แล้ววางใหม่ (ยาว ~70 ตัว มี `.` 2 จุด) |
| "The application did not respond" | Interactions Endpoint URL ไม่ได้ตั้ง หรือ deploy พัง | เช็ก `/api/health` แล้วตั้ง URL ใหม่ |
| ขึ้น "กำลังคิด..." ค้าง | function เกิน 60 วินาที | ดู Vercel -> Logs |
| Save Endpoint URL ไม่ผ่าน | `DISCORD_PUBLIC_KEY` ผิดหรือยังไม่ Redeploy | แก้ env แล้ว Redeploy |
| Action ช้ากว่า 07:30 | คิว GitHub | ปกติ ช้าได้ 5–30 นาที |

---

## 10. ความปลอดภัย

- ห้าม commit token, webhook URL หรือ API key ลง repo (`.env` อยู่ใน `.gitignore` แล้ว)
- `DISCORD_BOT_TOKEN` ใช้แค่ตอนลงทะเบียนคำสั่ง ไม่ต้องเก็บบน GitHub หรือ Vercel
- `/api/discord` ตรวจลายเซ็น Ed25519 ทุก request ก่อนทำงาน
- `/api/health` เปิดให้ทุกคนดู แต่บอกแค่ว่ามี env หรือไม่ ไม่แสดงค่า
- ถ้า token หรือ webhook หลุด ให้ Reset/ลบแล้วสร้างใหม่ทันที

---

## 11. ทางเลือกอื่น

ย้ายไปรันบน Raspberry Pi 4 (gateway bot หรือ Cloudflare Tunnel): ดู [option-raspberry-pi.md](option-raspberry-pi.md)
