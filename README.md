# 🃏 UNO Tabletop — Pro Party Edition

> เว็บเกม **UNO** แบบเรียลไทม์ระดับปาร์ตี้สำหรับเล่นกับเพื่อนและบอท (2–8 คน) พัฒนาด้วย **React 19 + TypeScript + Socket.IO + Redis AOF + Docker Compose** พร้อมโหมด **UNO No Mercy**, **Chaos Mode**, **ทีม 2v2**, **ระบบบัญชี + อัปโหลดรูปโปรไฟล์**, **เหรียญตรา**, และ **Web Audio BGM/SFX**

[![Docker Compose](https://img.shields.io/badge/Docker%20Compose-Ready-2496ED?logo=docker&logoColor=white)](./docker-compose.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](./tsconfig.base.json)
[![Node.js](https://img.shields.io/badge/Node.js-22%20Alpine-339933?logo=node.js&logoColor=white)](./Dockerfile.server)
[![Redis](https://img.shields.io/badge/Redis-7%20AOF-DC382D?logo=redis&logoColor=white)](./docker-compose.yml)
[![License](https://img.shields.io/badge/Bilingual-TH%20%2F%20EN-ffbe3d)](#)

---

## ✨ ฟีเจอร์หลัก (Feature Matrix)

| หมวดหมู่ | ฟีเจอร์ที่รองรับ |
| :--- | :--- |
| **โหมดการเล่น** | Classic UNO, **UNO No Mercy** (`Discard All`, `+6`, `+10`, Escalating Stack, คัดออกที่ 25 ใบ), **Chaos Mode** (5 เหตุการณ์ป่วนโต๊ะทุก 6 เทิร์น), **โหมดทีม 2v2** (เห็นไพ่เพื่อนร่วมทีม), **Play to 200 / 500** |
| **House Rules & บอท** | ปรับไพ่เริ่มต้น (`5 / 7 / 10` ใบ), Smart Combo (ลงเลขซ้ำรวดเดียว), Jump-In (แทรกนอกเทิร์น), Stack `+2 / +4`, กฎ `7-0` สลับมือ, Draw Until Playable, บอท 3 ระดับ (`Easy / Medium / Hard`) + ความเร็วแบบมนุษย์ (`Slow / Normal / Fast`) |
| **การควบคุมของหัวห้อง** | **Host Pause** (หยุดเวลาเทิร์น & บอท), **จบเกมกลับล็อบบี้** (`room:end_game`), **ปิดห้องถาวร** (`room:close`), **เตะผู้เล่นกลางเกม** (บอทรับช่วงต่อทันที), ย้ายสิทธิ์หัวห้อง, สลับที่นั่ง, ล็อกห้องสาธารณะ/ส่วนตัว |
| **บัญชี & โปรไฟล์** | เล่นทันทีแบบ **Guest** หรือสมัครสมาชิกเพื่อ **อัปโหลดรูปโปรไฟล์ของตัวเอง** (ครอป/บีบอัด WebP อัตโนมัติ), **ย้ายเครื่องกลางเกม** (Cross-Device Seat Takeover), **Auto-Resume**, 5 ลายหลังไพ่, 8 เหรียญตราถาวร, ประวัติ 10 ตาล่าสุด, Top 10 Leaderboard |
| **บรรยากาศ & ปาร์ตี้** | เสียงเอฟเฟกต์ + **3 สไตล์ BGM** (`Lo-Fi`, `Arcade`, `Night Lounge`), **Party Soundboard** (`Airhorn 🎺`, `Rimshot 🥁`, `Applause 👏`, `Dramatic 😱`), **Quick Taunts** บอลลูนคำพูด, รางวัล MVP จบตา, การ์ดแชร์ผลชนะ **PNG**, ธีมสนาม 3 แบบ (`Neon`, `Emerald`, `Midnight`), โหมดตาบอดสี (`R/B/G/Y`) |
| **UX & มือถือ** | รองรับมือถือแนวตั้ง/แนวนอน + PWA Installable, QR Code ชวนเพื่อน, แถบเรืองแสง 4 ด้านบอกเทิร์น, คู่มือไพ่พิเศษ, ประวัติไพ่ 8 ใบล่าสุด, แอนิเมชันสับกองไพ่, สลับภาษา **ไทย / English** |

---

## 🏗️ สถาปัตยกรรมระบบ (Architecture)

```mermaid
flowchart LR
    Client["Browser / Mobile PWA\n(React 19 + Vite + Tailwind v4)"]
    Nginx["Nginx Reverse Proxy\n(:8080)"]
    Server["Node.js Game Server\n(Express + Socket.IO)"]
    Shared["@uno/shared\n(Pure Engine + Bot AI)"]
    Redis[("Redis 7 AOF\nRooms, Sessions, Stats, History")]

    Client <-->|"HTTP / WebSocket"| Nginx
    Nginx <-->|"Proxy /api & /socket.io"| Server
    Server --> Shared
    Server <-->|"ioredis"| Redis
```

---

## 🚀 เริ่มต้นใช้งานใน 30 วินาที (Docker Compose)

```bash
# 1. คัดลอกไฟล์ตั้งค่า (ไม่บังคับ ค่าเริ่มต้นเปิดที่พอร์ต 8080)
cp .env.example .env

# 2. Build และรันทุก Service (Redis + Server + Web)
docker compose up --build -d

# 3. ตรวจสอบสถานะ
docker compose ps
```

เปิดเบราว์เซอร์ไปที่ **`http://localhost:8080`** (หรือ `http://<IP-เครื่อง>:8080` เพื่อเล่นกับเพื่อนในวง LAN เดียวกัน / สแกน QR Code จากหน้า Lobby)

---

## ⚙️ ตัวแปรสภาพแวดล้อม (Environment Variables)

| ตัวแปร | ค่าเริ่มต้น | คำอธิบาย |
| :--- | :--- | :--- |
| `WEB_PORT` | `8080` | พอร์ตภายนอกที่ Nginx เปิดให้บริการหน้าเว็บ + API + WebSocket |
| `PORT` | `3001` | พอร์ตภายในของ Node.js Server |
| `REDIS_URL` | `redis://redis:6379` | URL สำหรับเชื่อมต่อ Redis |
| `DISCONNECT_GRACE_MS` | `15000` | ระยะเวลารอ (ms) เมื่อผู้เล่นหลุดก่อนให้บอทเล่นแทนชั่วคราว |
| `ALLOW_AVATAR_UPLOAD` | `true` | เปิด/ปิดการอัปโหลดรูปโปรไฟล์ใหม่ (`false` จะบล็อกการอัปโหลดใหม่แต่**ยังคงรูปเดิมที่เคยอัปไว้ครบถ้วน**) |
| `ALLOW_GUEST_PLAY` | `true` | เปิด/ปิดการเข้าเล่นแบบ Guest (`false` จะบังคับให้ล็อกอินสมาชิกก่อนเล่น) |
| `MAX_PUBLIC_ROOMS` | `50` | จำนวนห้องสาธารณะสูงสุดที่เปิดพร้อมกันได้ |

---

## 🛠️ การพัฒนาและทดสอบ (Local Development)

```bash
# ติดตั้ง Dependencies ทั้ง Monorepo
npm install

# รัน Unit Tests (@uno/shared — Vitest)
npm test

# คอมไพล์ทุกแพ็กเกจ (@uno/shared, @uno/server, @uno/web)
npm run build
```

---

## 📁 โครงสร้างโปรเจกต์ (Monorepo Layout)

```text
uno-web/
├── packages/
│   └── shared/          # Pure UNO Engine, No Mercy, Chaos, Scoring, Bot AI & Unit Tests
├── apps/
│   ├── server/          # Express REST API, Socket.IO RoomManager & Redis Persistence
│   └── web/             # React 19 UI, Web Audio Engine, Canvas Avatar/Victory Card, i18n
├── docs/                # เอกสารทางเทคนิคฉบับเต็ม
├── docker-compose.yml   # Redis AOF + Server + Nginx Stack
├── Dockerfile.server
├── Dockerfile.web
└── nginx.conf
```

---

## 📚 เอกสารเพิ่มเติม (Documentation)

* [**Architecture & State Machine**](./docs/ARCHITECTURE.md) — โครงสร้างระบบ, Anti-Cheat Sanitization, Cross-Device Takeover, Redis Schema และ Web Audio
* [**Game Rules & Scoring**](./docs/GAME_RULES.md) — กติกา Classic UNO, No Mercy, Chaos Mode, House Rules, Achievements และ Match Awards
* [**REST API & Socket.IO Reference**](./docs/API.md) — รายละเอียด Endpoints, Avatar Upload Constraints และ Socket Events ทั้งหมด
* [**Deployment & Operations**](./docs/DEPLOYMENT.md) — การขึ้น Production, HTTPS Reverse Proxy, การสำรองข้อมูล Redis AOF และ Troubleshooting
