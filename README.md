# UNO Tabletop — Multiplayer Friends & Bots

เว็บเกม **UNO** แบบเรียลไทม์สำหรับเล่นกับเพื่อนและบอท (2–8 คน) รองรับการรันครบชุดด้วย **Docker Compose** (React + Node.js/Socket.IO + Redis AOF + Nginx)

## ฟีเจอร์หลัก
- **กติกา Classic UNO + House Rules**: เปิด/ปิด Stack `+2`, Stack `+4`, จั่วจนกว่าจะลงได้ (Draw Until Playable), กฎสลับมือ `7-0`, และตัวจับเวลาต่อตา (`Off / 15s / 30s / 60s`)
- **ผสมคนกับบอทได้ (2–8 คน)**: เลือกระดับบอท **Easy / Medium / Hard** พร้อมระบบบอทเล่นแทนชั่วคราวเมื่อผู้เล่นหลุดเกิน 15 วินาที
- **Guest & Account Login + ย้ายเครื่องกลางเกม**: เล่นแบบ Guest ได้ทันที หรือสมัคร/ล็อกอินเพื่อรับช่วงต่อที่นั่งเดิมจากเครื่องอื่นได้ตลอดเวลา
- **Challenge +4 & Catch UNO! (+2)**: จับโกหกไพ่ `+4` และกดจับผิดคนลืมกด `UNO!`
- **Spectator Mode, Chat, Emotes & SFX**: โหมดคนดูเมื่อเกมเริ่มไปแล้ว, แชต + Event Log, Emote ด่วน, เสียงสังเคราะห์ Web Audio API และสลับภาษา **ไทย / English**

## การรันด้วย Docker Compose

```bash
cp .env.example .env # (ไม่บังคับ ค่าเริ่มต้นพอร์ต 8080)
docker compose up --build -d
```

เปิดเบราว์เซอร์ไปที่: `http://localhost:8080`

ดูสถานะและ log:
```bash
docker compose ps
docker compose logs -f server
```

หยุดการทำงาน:
```bash
docker compose down
```

## การรันพัฒนาและทดสอบ (Local Development)

```bash
npm install
npm test
npm run build
```
