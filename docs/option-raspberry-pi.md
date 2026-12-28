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

## ทางเลือก B: Cloudflare Tunnel (ใช้โค้ด Interactions เดิม)

แทนที่จะเขียนบอท gateway ใหม่ ให้คง `api/discord.ts` แบบเดิม แล้วเปิดผ่าน tunnel

```
Discord -> https://news.<โดเมน> -> Cloudflare -> cloudflared (บน Pi) -> localhost:3000
```

ข้อดี
- ฟรี ไม่ต้องเปิด port บน router ไม่ต้องมี IP คงที่
- ได้ HTTPS ให้อัตโนมัติ
- ใช้โค้ดเดิมเกือบทั้งหมด

ต้องมี
- โดเมนที่อยู่บน Cloudflare (ถ้าใช้ quick tunnel `trycloudflare.com` URL จะเปลี่ยนทุกครั้งที่รีสตาร์ต ใช้ทำงานจริงไม่ได้)
- ไฟล์ server เล็กๆ (เช่น `server.ts` ด้วย `node:http`) ที่เรียก `POST()` ใน `api/discord.ts`
- แทน `waitUntil` จาก `@vercel/functions` ด้วยการรัน promise ทิ้งไว้ (บน Pi process ไม่ดับ)

ขั้นตอน
1. `cloudflared tunnel login`
2. `cloudflared tunnel create noti-news`
3. `cloudflared tunnel route dns noti-news news.<โดเมน>`
4. ตั้ง config ให้ชี้ `http://localhost:3000`
5. `sudo cloudflared service install` ให้เปิดเองหลังรีบูต
6. Discord Developer Portal -> Interactions Endpoint URL = `https://news.<โดเมน>/api/discord`

เทียบกับ gateway: tunnel แก้โค้ดน้อยกว่า แต่ต้องมีโดเมน, gateway ไม่ต้องมีโดเมนแต่ต้องเขียนบอทใหม่

## แบบผสม (แนะนำ)

- ข่าวเช้า: คงไว้ที่ GitHub Actions (ไม่กระทบถ้า Pi ดับ)
- ตอบแชท: ย้ายไป Pi แทน Vercel
