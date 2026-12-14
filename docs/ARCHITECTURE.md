# System Architecture — UNO Tabletop

## 1. Monorepo Package Design

UNO Tabletop is structured as an **npm workspaces** monorepo with strict separation between pure deterministic game logic, real-time server orchestration, and React UI rendering:

1. **`packages/shared` (`@uno/shared`)**
   * Zero runtime dependencies on Express, Socket.IO, or React.
   * Contains `deck.ts` (108/110-card Classic, 116/118-card UNO Flip! dual-sided, 120/122-card No Mercy deck with opaque non-leaking card IDs `c_{seq}_{salt}`), `engine.ts` (pure state transitions, validation, scoring, Chaos disruptions, Mercy Rule elimination, match awards, and viewer sanitization), `bot.ts` (Easy/Medium/Hard AI), and `progression.ts` (XP curve Lv.1–50, 6 rank tiers, 5 daily quests, 6 avatar frames, and 7 card back unlock levels).
   * Shared TypeScript contracts (`ClientToServerEvents`, `ServerToClientEvents`, `SanitizedRoomState`, etc.) guarantee end-to-end type safety between server and client.

2. **`apps/server` (`@uno/server`)**
   * Node.js 22 + Express + Socket.IO + `ioredis`.
   * Server-authoritative: clients never mutate `GameState` directly; every move is validated by `@uno/shared` on the server and persisted to Redis with AOF enabled.

3. **`apps/web` (`@uno/web`)**
   * React 19 + Vite 6 + Tailwind CSS v4 + Web Audio API + HTML5 Canvas.
   * Zero external audio assets — all SFX, BGM (`Lo-Fi`, `Arcade`, `Lounge`), and Party Soundboard clips are synthesized in-browser via Web Audio API.
   * Profile photos (`192×192` WebP/JPEG) and Victory Cards (`900×520` PNG) are processed client-side on `<canvas>`.

---

## 2. Anti-Cheat & State Sanitization

Before broadcasting `room:state`, `sanitizeRoomForViewer(room, viewerId)` in `packages/shared/src/engine.ts` strips private information:
* `myHand` contains **only** the viewing player's cards (`[]` for spectators).
* Opponents receive `cardCount`, `calledUno`, and `eliminated` — never their `hand` array.
* In **2v2 Team Mode**, `partnerHand` is populated **only** for the matching teammate (`seat.team === viewerSeat.team && seat.id !== viewerId`).
* `drawPile` is never sent; only `drawPileCount` (and `drawPileTopOpposite` in UNO Flip! when `flipShowOppositeSide` is enabled) is exposed.
* `discardPile` exposes `topCard`, `previousCard`, and `recentDiscards` (up to last 8 cards).
* `stripCardAlt()` strips opposite-side `.alt` faces from `myHand`, `partnerHand`, `topCard`, `previousCard`, and `recentDiscards`, while `oppositeCards` is populated only for opponents (or all seats for spectators) when `flipShowOppositeSide` is enabled.
* `lastDrawnCardId` is exposed **only** to the active turn owner (`null` for all opponents and spectators).

---

## 3. Cross-Device Seat Takeover & Disconnect Grace

```mermaid
sequenceDiagram
    participant Phone as Client A (Phone)
    participant Server as UNO Server (RoomManager)
    participant PC as Client B (Desktop)

    Phone->>Server: Connected as User X in Room ABC123
    PC->>Server: POST /api/auth/login (User X)
    Server-->>PC: token + activeRoomCode: "ABC123"
    PC->>Server: Socket Connect + room:join("ABC123")
    Server->>Phone: emit('session:taken_over') + disconnect(true)
    Note over Server: activeSockets.set(userX, pcSocketId)
    Server-->>PC: emit('room:state', fullSeatAndHand)
```

* If a player disconnects without another device taking over, a **15-second grace timer** (`DISCONNECT_GRACE_MS`) starts.
* If they reconnect within 15s, the timer cancels seamlessly.
* If the timer expires mid-game, `seat.botControlled = true` activates so bots play for them until they return or are kicked by the host.

---

## 4. Redis Key Schema

| Key Pattern | Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `uno:room:{CODE}` | JSON String | 24h | Full `RoomState` snapshot |
| `uno:public_rooms` | Set | Persistent | Index of public room codes |
| `uno:user:name:{lower}` | String | Persistent | Username → `userId` lookup |
| `uno:user:profile:{userId}` | JSON String | Persistent | Account credentials, `displayName`, `avatar` (emoji or base64 image), `avatarFrame`, `cardBack` |
| `uno:user:stats:{userId}` | JSON String | Persistent | `gamesPlayed`, `gamesWon`, streaks, `highestRoundScore`, `achievements`, `xp`, `level` |
| `uno:user:quests:{userId}:{YYYY-MM-DD}` | JSON String | 48h | Daily 3 quests & progress for UTC date |
| `uno:user:history:{userId}` | List (max 10) | Persistent | Last 10 `MatchHistoryEntry` records |
| `uno:leaderboard:wins` | Sorted Set | Persistent | Global Top 10 leaderboard ranked by wins |
| `uno:session:{token}` | JSON String | 7d (Guest) / 30d (Member), sliding | Active Bearer auth session |
| `uno:user:sessions:{userId}` | Set | max(ttl, 30d) | Active session tokens index for multi-device revocation |
| `uno:user:activeRoom:{userId}` | String | 24h | Current room code for Auto-Resume & cross-device login |
| `uno:server:policy` | JSON String | Persistent | Runtime Admin policy & global announcement overrides |
| `uno:rl:{prefix}:{ip}` | String | `windowSeconds` | Atomic Lua sliding-bucket API rate-limit counter |

---

## 5. Multi-Hop Reverse Proxy & Security Architecture

* Container `web` (`nginx:1.27-alpine`) preserves incoming `X-Forwarded-Proto` via `map $http_x_forwarded_proto $forwarded_proto`, forwards `X-Forwarded-Host` / `X-Forwarded-Port`, disables buffering/caching on `/socket.io/`, and applies `Content-Security-Policy` + security headers on all HTML/asset responses.
* Express uses configurable `TRUST_PROXY` (`1` for direct Docker, `2` behind an outer proxy like Nginx Proxy Manager, `3` behind Cloudflare + NPM) so `req.ip` accurately resolves the real client IP without allowing `X-Forwarded-For` spoofing.
* When `CORS_ORIGIN` is configured, both Express CORS and Socket.IO's `allowRequest` handshake enforce strict origin matching, backed by per-IP WebSocket connection caps (`MAX_SOCKETS_PER_IP`).

---

## 6. Web Audio Engine (`apps/web/src/lib/sound.ts`)

* **DynamicsCompressor** protects against clipping when multiple SFX and BGM play simultaneously.
* **BGM Loop**: Uses a single reusable `BiquadFilterNode`, assigns `window.setInterval` prior to firing the first chord tick (preventing re-entrant recursion), and skips scheduling while `document.hidden` is `true` so background tabs never accumulate queued notes.
