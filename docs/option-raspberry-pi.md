# ทางเลือก: ย้าย bot ไปรันบน Raspberry Pi 4

สถานะ: ไอเดีย ยังไม่ได้ทำ (บันทึก 2026-12-28)

ตอนนี้ใช้: GitHub Actions (ข่าวเช้า 07:30) + Vercel (`/news` ผ่าน Interactions Endpoint)

## ข้อดี

- ใช้ discord.js แบบ gateway ได้ บอทต่อออกไปหา Discord เอง
  ไม่ต้องมี URL สาธารณะ ไม่ต้องเปิด port
- ไม่มีลิมิต 60 วินาทีแบบ Vercel
- ทำเพิ่มได้: แท็กบอทแล้วถามเลย (ไม่ต้อง `/news`), จำบทสนทนา, ส่งข่าวหลายรอบต่อวัน

## ข้อเสีย

- ไฟดับ / เน็ตหลุด = บอทหยุด
- ต้องดูแลเอง (อัปเดต, SD card เสีย)
- ค่าไฟประมาณเดือนละ 20–40 บาท

## ถ้าทำจริง

1. ติดตั้ง Node 22 บน Pi (ARM ใช้ได้)
2. เปลี่ยน `api/discord.ts` เป็นบอท discord.js gateway (ใช้ `DISCORD_BOT_TOKEN`)
3. ใช้ `pm2` หรือ `systemd` ให้บอทเปิดเองหลังรีบูต
4. `cron` 07:30 รัน `npm start` (หรือคงไว้บน GitHub Actions)
5. เก็บ `state/seen-urls.json` ในเครื่อง ไม่ต้อง commit
6. ใช้ SSD แทน SD card

## แบบผสม (แนะนำ)

- ข่าวเช้า: คงไว้ที่ GitHub Actions (ไม่กระทบถ้า Pi ดับ)
- ตอบแชท: ย้ายไป Pi แทน Vercel
