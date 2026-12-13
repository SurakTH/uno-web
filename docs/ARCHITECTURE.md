# System Architecture — UNO Tabletop

## 1. Monorepo Package Design

UNO Tabletop is structured as an **npm workspaces** monorepo with strict separation between pure deterministic game logic, real-time server orchestration, and React UI rendering:

1. **`packages/shared` (`@uno/shared`)**
   * Zero runtime dependencies on Express, Socket.IO, or React.
   * Contains `deck.ts` (108-card Classic / 120-card No Mercy deck), `engine.ts` (pure state transitions, validation, scoring, Chaos disruptions, Mercy Rule elimination, match awards, and viewer sanitization), and `bot.ts` (Easy/Medium/Hard AI).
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
* `drawPile` is never sent; only `drawPileCount` is exposed.
* `discardPile` exposes `topCard`, `previousCard`, and `recentDiscards` (up to last 8 cards).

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
| `uno:user:profile:{userId}` | JSON String | Persistent | Account credentials, displayName, avatar (emoji or base64 image), cardBack |
| `uno:user:stats:{userId}` | JSON String | Persistent | `gamesPlayed`, `gamesWon`, streaks, `highestRoundScore`, `achievements` |
| `uno:user:history:{userId}` | List (max 10) | Persistent | Last 10 `MatchHistoryEntry` records |
| `uno:leaderboard:wins` | Sorted Set | Persistent | Global Top 10 leaderboard ranked by wins |
| `uno:session:{token}` | JSON String | 1d (Guest) / 30d (Member) | Active Bearer auth session |
| `uno:user:activeRoom:{userId}` | String | 24h | Current room code for Auto-Resume & cross-device login |

---

## 5. Web Audio Engine (`apps/web/src/lib/sound.ts`)

* **DynamicsCompressor** protects against clipping when multiple SFX and BGM play simultaneously.
* **BGM Loop**: Uses a single reusable `BiquadFilterNode`, assigns `window.setInterval` prior to firing the first chord tick (preventing re-entrant recursion), and skips scheduling while `document.hidden` is `true` so background tabs never accumulate queued notes.
