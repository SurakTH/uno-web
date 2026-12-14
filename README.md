<div align="center">

# 🃏 UNO Tabletop — Pro Party Edition

**เว็บเกม UNO ออนไลน์แบบเรียลไทม์ระดับปาร์ตี้สำหรับเล่นกับเพื่อนและบอท (2–8 คน)**  
พัฒนาด้วย **React 19 + TypeScript + Socket.IO + Redis AOF + Docker Compose**  
รองรับโหมด **UNO Flip! 🌓**, **UNO No Mercy 💀**, **Chaos Mode ⚡**, **ทีม 2v2**, **อัปโหลดรูปโปรไฟล์**, **เหรียญตรา**, **BGM 3 สไตล์**, และ **Responsive บนมือถือ**

[![Docker Compose](https://img.shields.io/badge/Docker%20Compose-Ready-2496ED?logo=docker&logoColor=white)](./docker-compose.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](./tsconfig.base.json)
[![Node.js](https://img.shields.io/badge/Node.js-22%20Alpine-339933?logo=node.js&logoColor=white)](./Dockerfile.server)
[![Redis](https://img.shields.io/badge/Redis-7%20AOF-DC382D?logo=redis&logoColor=white)](./docker-compose.yml)
[![Bilingual](https://img.shields.io/badge/Language-TH%20%2F%20EN-ffbe3d)](#)

<br />

<img src="./docs/images/gameplay-arena.png" alt="UNO Tabletop Gameplay Arena" width="100%" />

</div>

---

## 📸 ตัวอย่างหน้าจอ (Screenshots Gallery)

<table>
  <tr>
    <td align="center" width="50%">
      <strong>🏠 หน้าแรก (Clean Play Hub)</strong><br />
      <sub>เล่นด่วน 1 คลิก, สร้าง/เข้าร่วมห้อง, ห้องสาธารณะ, อันดับ และบัญชี</sub><br /><br />
      <img src="./docs/images/home-hub.png" alt="Home Hub" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>🎛️ ห้องล็อบบี้ &amp; กติกา Custom</strong><br />
      <sub>ตั้งค่าไพ่เริ่มต้น, ความเร็วบอท, เวลาต่อตาแบบตัวเลข, Ready Check &amp; รหัสห้อง</sub><br /><br />
      <img src="./docs/images/lobby-setup.png" alt="Lobby Setup" width="100%" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>👤 บัญชี เหรียญตรา &amp; สกิน</strong><br />
      <sub>อัปโหลดรูปโปรไฟล์ตัวเอง, 7 ลายหลังไพ่, 6 กรอบอวาตาร์, 3 ธีมสนาม, 8 เหรียญตรา &amp; ประวัติ</sub><br /><br />
      <img src="./docs/images/account-hub.png" alt="Account Hub" width="100%" />
    </td>
    <td align="center" width="50%">
      <strong>📱 เล่นลื่นบนมือถือ (Mobile PWA)</strong><br />
      <sub>แถบคู่แข่งเลื่อนข้าง, กรอบทองบอกเทิร์น, ปุ่มจั่ว/เรียงไพ่ถนัดมือ</sub><br /><br />
      <img src="./docs/images/mobile-gameplay.png" alt="Mobile Gameplay" width="230" />
    </td>
  </tr>
</table>

---

## ✨ ฟีเจอร์หลัก (Feature Matrix)

| หมวดหมู่ | ฟีเจอร์ที่รองรับ |
| :--- | :--- |
| **โหมดการเล่น** | Classic UNO, **UNO Flip! 🌓** (ไพ่ 2 หน้า Light/Dark + **เห็นอีกด้านของเพื่อน & กองจั่ว 👁️** เปิด/ปิดได้), **UNO No Mercy 💀** (`Discard All`, `+6`, `+10`, คัดออกที่ 25 ใบ), **Wild Target +4 🎯** (เลือกจิ้มใครก็ได้จั่ว +4), **Best of 3 / Best of 5 🏆**, **Chaos Mode** (Event Spotlight + ล้อสุ่ม), **โหมดทีม 2v2**, **Play to Score (`50–2000`)** |
| **House Rules & บอท** | ปรับไพ่เริ่มต้น (`2–12` ใบ), ความเร็วบอท (`0.5–10s`), เวลาต่อตา (`0` หรือ `5–180s`), **บอทขี้แซวมีชีวิตชีวา 🤖💬**, Smart Combo (ลงเลขซ้ำรวดเดียว), Jump-In (แทรกนอกเทิร์น), Stack `+2 / +4`, กฎ `7-0` สลับมือ, Draw Until Playable, บอท 3 ระดับ (`Easy / Medium / Hard`) |
| **การควบคุมของหัวห้อง & ระบบล้างห้อง** | **Ready Check** (กดย้ำ 3 รอบเพื่อบังคับเริ่ม), **Host Pause**, **จบเกมกลับล็อบบี้**, **ปิดห้องถาวร**, **เตะผู้เล่นกลางเกม**, **Auto-Reaper** ล้างห้องร้างอัตโนมัติ, บังคับ 1 ห้องต่อคน, **Admin Close/Cleanup** ผ่าน `.env` |
| **บัญชี, XP & ความปลอดภัย** | **Guest** หรือสมาชิก, **อัปโหลดรูปโปรไฟล์**, **เปลี่ยนรหัสผ่าน & ลบบัญชีถาวร**, **API Rate Limiter**, **ระบบเลเวล XP & ยศ + เควสรายวัน 3 เควส**, ปลดล็อก **กรอบอวาตาร์เรืองแสง 5 แบบ** & **ลายหลังไพ่ 7 แบบ** (`Prism`, `Obsidian`), 8 เหรียญตรา, ประวัติ 10 ตาล่าสุดพร้อมไทม์ไลน์, Leaderboard |
| **Admin & แชร์ลิงก์** | **Admin Control Panel** (ดูห้องทั้งหมดรวมส่วนตัว, ปรับ Policy สดลง Redis, ประกาศทั่วเว็บ), **Nginx Anti-Cache + แจ้งอัปเดตเวอร์ชันใหม่**, **OpenGraph Preview (LINE/Discord)** + ปุ่ม **Share มือถือ** |
| **บรรยากาศ & ปาร์ตี้** | **กราฟสรุปเกม & ไทม์ไลน์จุดพลิกเกม 📈**, **คนดูทายผู้ชนะรับ +30 XP 🔮**, **แอนิเมชันแจกไพ่เรียงใบ + Haptics มือถือ**, เสียงเอฟเฟกต์ + **3 สไตล์ BGM**, **Party Soundboard**, **Quick Taunts**, **Spectator Live Cheer**, รางวัล MVP, การ์ดแชร์ผลชนะ **PNG**, ธีมสนาม 3 แบบ, โหมดตาบอดสี |
| **UX & ประสิทธิภาพ** | **Vite Code-Splitting + Lazy-Load** โหลดไวบนมือถือ 4G/5G, **โลโก้แอป PWA ใหม่ (512/192/Maskable/Apple Touch)**, รองรับมือถือแนวตั้ง/แนวนอน + QR Code ชวนเพื่อน, แถบเรืองแสง 4 ด้านบอกเทิร์น, สลับภาษา **ไทย / English** |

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
| `WEB_BIND_HOST` | `0.0.0.0` | IP ที่ Docker bind พอร์ต Nginx (`127.0.0.1` เมื่อมี Proxy บนเครื่องเดียวกัน) |
| `WEB_PORT` | `8080` | พอร์ตภายนอกที่ Container Nginx เปิดให้บริการหน้าเว็บ + API + WebSocket |
| `PORT` | `3001` | พอร์ตภายในของ Node.js Server |
| `REDIS_URL` | `redis://redis:6379` | URL สำหรับเชื่อมต่อ Redis |
| `TRUST_PROXY` | `1` | จำนวน Proxy hop ที่เชื่อถือ (`1` = Docker ตรง, `2` = หลัง NPM/Nginx/Caddy, `3` = Cloudflare + Proxy) |
| `MAX_SOCKETS_PER_IP` | `25` | จำกัดจำนวน WebSocket Connection พร้อมกันสูงสุดต่อ IP จริง |
| `CORS_ORIGIN` | *(ว่าง)* | โดเมนที่อนุญาตสำหรับ CORS & WebSocket `Origin` (เช่น `https://uno.suraknet.space` ถ้าว่างจะเปิดรับทุก Origin) |
| `BUILD_VERSION` | *(ว่าง)* | เลขเวอร์ชันสำหรับตรวจอัปเดตหน้าเว็บอัตโนมัติ (ถ้าว่างใช้ timestamp ตอนบูต) |
| `DISCONNECT_GRACE_MS` | `15000` | ระยะเวลารอ (ms) เมื่อผู้เล่นหลุดก่อนให้บอทเล่นแทนชั่วคราว |
| `ALLOW_AVATAR_UPLOAD` | `true` | เปิด/ปิดการอัปโหลดรูปโปรไฟล์ใหม่ (`false` จะบล็อกการอัปโหลดใหม่แต่**ยังคงรูปเดิมที่เคยอัปไว้ครบถ้วน**) |
| `ALLOW_GUEST_PLAY` | `true` | เปิด/ปิดการเข้าเล่นแบบ Guest (`false` จะบังคับให้ล็อกอินสมาชิกก่อนเล่น) |
| `ALLOW_REGISTRATION` | `true` | เปิด/ปิดการสมัครสมาชิกใหม่ (`false` จะปิดฟอร์มสมัครและคืน `403 REGISTRATION_DISABLED` แต่สมาชิกเดิมยังล็อกอินได้) |
| `ALLOW_ADMIN_POLICY_EDIT` | `true` | เปิด/ปิดการแก้นโยบาย `.env` ผ่านหน้า Admin Web (`false` จะล็อกหน้า Policy เป็นอ่านอย่างเดียวและใช้ค่าจาก `.env` 100% — ยังจัดการห้องและส่งประกาศได้ปกติ) |
| `MAX_PUBLIC_ROOMS` | `50` | จำนวนห้องสาธารณะสูงสุดที่เปิดพร้อมกันได้ |
| `MAX_TOTAL_ROOMS` | `200` | จำนวนห้องรวมสูงสุดบนเซิร์ฟเวอร์ (Public + Private) กันสแปมสร้างห้อง |
| `EMPTY_LOBBY_TTL_SECONDS` | `30` | ลบห้อง Lobby ที่ไม่มีคนออนไลน์อัตโนมัติหลัง N วินาที |
| `EMPTY_GAME_TTL_SECONDS` | `180` | ลบห้องกำลังเล่นที่ไม่มีคนออนไลน์อัตโนมัติหลัง N วินาที (ซ่อนจากหน้าเว็บทันที) |
| `IDLE_ROOM_TTL_SECONDS` | `1800` | ลบห้องที่ไม่มีความเคลื่อนไหวเกิน N วินาที |
| `ADMIN_USERNAMES` | *(ว่าง)* | รายชื่อ username แอดมินคั่นด้วย `,` (เช่น `surak`) เพื่อเปิดปุ่มปิด/ล้างห้องจากหน้าเว็บ |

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
├── docs/                # เอกสารทางเทคนิค + ภาพหน้าจอ (docs/images/)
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
