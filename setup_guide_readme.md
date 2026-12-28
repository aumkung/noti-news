# Daily Tech & Market Digest (LINE Bot)

บอทสรุปข่าวสาย Tech, IT, Hardware, Software Development, Security, AI และราคาสินทรัพย์ (BTC, ทองคำ) ส่งเข้า LINE อัตโนมัติทุกเช้าผ่าน **GitHub Actions + TypeScript + Gemini API**

## โครงสร้างโปรเจกต์

```text
daily-tech-line-digest/
├── .github/workflows/daily-digest.yml   # ตั้งเวลารันอัตโนมัติ (Cron)
├── config/sources.json                  # รายชื่อ RSS Feeds และจำนวนข่าวต่อหมวด
├── state/seen-urls.json                 # เก็บ URL ที่ส่งแล้วเพื่อกันข่าวซ้ำ
├── src/
│   ├── index.ts                         # Entrypoint หลัก
│   ├── ingest.ts                        # ดึงข่าวจาก RSS และราคา BTC / ทองคำ
│   ├── dedup.ts                         # กรองข่าวซ้ำและคัดจำนวนต่อหมวด
│   ├── summarize.ts                     # สรุปข่าวภาษาไทยด้วย Gemini (Structured Output)
│   ├── render-line.ts                   # จัดรูปแบบข้อความสำหรับ LINE
│   ├── line.ts                          # ส่ง Push Message เข้า LINE
│   └── types.ts                         # Zod Schema และ TypeScript Types
├── package.json
└── tsconfig.json
```

---

## ขั้นตอนการ Setup

### 1. เตรียม API Keys และ Tokens

#### A. Gemini API Key (ฟรี)
1. เข้าไปที่ [Google AI Studio](https://aistudio.google.com/) และล็อกอินด้วยบัญชี Google
2. กด **Get API key** > **Create API key**
3. คัดลอก Key เก็บไว้ใช้เป็น `GEMINI_API_KEY`

#### B. LINE Messaging API
1. เข้าไปที่ [LINE Developers Console](https://developers.line.biz/console/)
2. สร้าง **Provider** ใหม่ (หรือเลือกที่มีอยู่) แล้วสร้าง Channel ประเภท **Messaging API**
3. เข้าไปที่แท็บ **Messaging API**:
   - สแกน QR Code เพื่อ **แอดบอทเป็นเพื่อน** ในแอป LINE (หากต้องการส่งเข้ากลุ่ม ให้เชิญบอทเข้ากลุ่มด้วย)
   - เลื่อนลงไปที่หัวข้อ **Channel access token (long-lived)** แล้วกด **Issue** เก็บค่านี้ไว้เป็น `LINE_CHANNEL_ACCESS_TOKEN`
4. เข้าไปที่แท็บ **Basic settings**:
   - เลื่อนลงไปล่างสุดเพื่อคัดลอก **Your user ID** (ขึ้นต้นด้วย `U...`) เก็บไว้เป็น `LINE_TARGET_ID`

---

### 2. ทดสอบรันในเครื่อง (Dry Run)

แตกไฟล์ ZIP แล้วเปิด Terminal เข้าไปในโฟลเดอร์โปรเจกต์:

```bash
cd daily-tech-line-digest
npm install
```

ทดสอบดึงข่าวและให้ Gemini สรุปผลโดยยังไม่ยิงเข้า LINE:

```bash
# macOS / Linux
GEMINI_API_KEY="ใส่_GEMINI_API_KEY_ของคุณ" npm run dry-run

# Windows (PowerShell)
$env:GEMINI_API_KEY="ใส่_GEMINI_API_KEY_ของคุณ"; npm run dry-run
```

> **หมายเหตุ:** หากพบว่า RSS บางแหล่งขึ้น `[WARN] Feed failed` หรือต้องการเพิ่ม/ลดแหล่งข่าว สามารถแก้ไขได้โดยตรงในไฟล์ `config/sources.json`

---

### 3. อัปโหลดขึ้น GitHub และตั้งค่า Secrets

1. สร้าง Repository ใหม่บน GitHub (แนะนำให้ตั้งเป็น **Private**)
2. Push โค้ดทั้งหมดในโฟลเดอร์ขึ้นไปที่ branch `main`:
   ```bash
   git init
   git add .
   git commit -m "feat: initial daily tech line digest"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
3. ไปที่หน้า Repository บน GitHub > **Settings** > **Secrets and variables** > **Actions**
4. กด **New repository secret** และเพิ่มตัวแปรให้ครบทั้ง 3 ตัว:
   - `GEMINI_API_KEY`
   - `LINE_CHANNEL_ACCESS_TOKEN`
   - `LINE_TARGET_ID`
5. เปิดสิทธิ์ให้ Workflow บันทึกสถานะข่าวที่ส่งแล้ว (`state/seen-urls.json`):
   - ไปที่ **Settings** > **Actions** > **General**
   - เลื่อนลงมาที่หัวข้อ **Workflow permissions**
   - เลือก **Read and write permissions** แล้วกด **Save**

---

### 4. ทดสอบรันจริงและตั้งเวลาอัตโนมัติ

1. ไปที่แท็บ **Actions** บน GitHub
2. เลือก Workflow ชื่อ **Daily Tech & Market Digest** ทางเมนูซ้าย
3. กดปุ่ม **Run workflow** > **Run workflow** เพื่อทดสอบยิงข้อความเข้า LINE ทันที
4. เมื่อรันสำเร็จ ระบบจะ:
   - ส่งสรุปข่าวและราคาตลาดเข้าแชต LINE ของคุณ
   - อัปเดตไฟล์ `state/seen-urls.json` ใน Repo อัตโนมัติเพื่อไม่ให้ส่งข่าวซ้ำในวันถัดไป

---

## การปรับแต่งเพิ่มเติม

- **เปลี่ยนเวลาส่ง:** แก้ไขค่า `cron` ในไฟล์ `.github/workflows/daily-digest.yml` (ค่าเริ่มต้นคือ `30 0 * * *` ซึ่งตรงกับ **07:30 น.** เวลาประเทศไทย UTC+7)
- **เปลี่ยนจำนวนข่าวต่อหมวด:** แก้ไขค่า `"maxItemsPerCategory"` ในไฟล์ `config/sources.json` (ค่าเริ่มต้นคือ `2`)
- **เพิ่ม/ลบแหล่งข่าว RSS:** แก้ไขรายการใน `"feeds"` ของไฟล์ `config/sources.json` โดยระบุ `category` ให้ตรงกับหมวดที่มี (`it`, `it_hardware`, `software_dev`, `security`, `ai`, `ai_dev_tools`)

---

## การแก้ปัญหาเบื้องต้น (Troubleshooting)

| อาการที่พบ | สาเหตุที่เป็นไปได้ | วิธีแก้ไข |
| :--- | :--- | :--- |
| `LINE push failed (401)` | `LINE_CHANNEL_ACCESS_TOKEN` ไม่ถูกต้องหรือหมดอายุ | กด Issue token ใหม่ใน LINE Developers Console แล้วอัปเดตใน GitHub Secrets |
| `LINE push failed (400)` | ยังไม่ได้แอดบอทเป็นเพื่อน หรือ `LINE_TARGET_ID` ผิด | สแกน QR Code แอดบอทเป็นเพื่อนใน LINE และเช็ก User ID อีกครั้ง |
| Step `Commit seen URLs` Error 403 | GitHub Actions ไม่มีสิทธิ์เขียนไฟล์ลง Repo | ตั้งค่า **Read and write permissions** ใน `Settings > Actions > General` |
| Gemini แจ้ง Error ชื่อโมเดล | บัญชีหรือภูมิภาคยังไม่รองรับชื่อโมเดลที่ระบุ | ตรวจสอบชื่อโมเดลที่รองรับใน Google AI Studio แล้วแก้ใน `src/summarize.ts` |