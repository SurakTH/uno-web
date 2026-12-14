# REST API & Socket.IO Reference

## 1. REST Endpoints (`/api/*`)

All authenticated routes accept `Authorization: Bearer <token>`.

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status: "ok", redis: "ok" }` or `503` |
| `GET` | `/api/config` | Public | Returns effective server policy (`allowAvatarUpload`, `allowGuestPlay`, `allowRegistration`, `maxPublicRooms`, `announcement`) |
| `GET` | `/api/version` | Public | Returns current server boot version (`{ version }`) for live update detection |
| `GET` | `/api/rooms` | Public / Admin | Lists active public rooms (`PublicRoomSummary[]` with `onlineCount`, `updatedAt`); hides 0-online rooms unless Admin |
| `GET` | `/api/admin/overview` | Admin Bearer | Returns `uptimeSec`, `onlineSockets`, `redisOk`, `version`, `allowAdminPolicyEdit`, `policy`, `envDefaults`, and ALL rooms (public + private) |
| `PATCH` | `/api/admin/policy` | Admin Bearer | Updates runtime policy & global `announcement` in Redis immediately; policy fields return `403 ADMIN_POLICY_LOCKED` when `ALLOW_ADMIN_POLICY_EDIT=false` (`announcement` still works) |
| `POST` | `/api/admin/policy/reset` | Admin Bearer | Resets runtime policy overrides back to `.env` defaults (`403 ADMIN_POLICY_LOCKED` when `ALLOW_ADMIN_POLICY_EDIT=false`) |
| `DELETE` | `/api/admin/rooms/:code` | Admin Bearer | Force-close any room (`ADMIN_CLOSED`), requires username in `ADMIN_USERNAMES` |
| `POST` | `/api/admin/rooms/cleanup` | Admin Bearer | Immediately sweep all empty (0-online) rooms from memory & Redis |
| `GET` | `/api/leaderboard` | Public | Top 10 registered players by wins |
| `POST` | `/api/auth/guest` | Public | Creates a **7d sliding** guest session `{ token, user, activeRoomCode }` (`403 GUEST_DISABLED` when disabled) |
| `POST` | `/api/auth/register` | Public | Registers a member account (30d sliding session); accepts optional `avatar` and `cardBack` (`403 REGISTRATION_DISABLED` when disabled) |
| `POST` | `/api/auth/login` | Public | Authenticates member and returns `activeRoomCode` if currently seated |
| `GET` | `/api/auth/me` | Bearer | Returns current `user` (with `xp`, `level`, `dailyQuests`, `achievements`, `avatarFrame`, `isAdmin`) and `activeRoomCode` |
| `PATCH` | `/api/auth/profile` | Bearer | Updates `displayName`, `avatar`, `avatarFrame` (members), and `cardBack`; preserves `stats` & `isAdmin` and syncs live to active room |
| `POST` | `/api/auth/change-password` | Bearer | Verifies `currentPassword`, updates password, **rotates & returns `{ ok, token }`**, revokes all other sessions, and disconnects old live sockets |
| `DELETE` | `/api/auth/account` | Bearer | Verifies `password`, disconnects live sockets, removes from active room, revokes **all** sessions, and permanently deletes profile, stats, quests, history & session |
| `GET` | `/api/auth/history` | Bearer | Returns last 10 `MatchHistoryEntry` records (with `durationSec`, `totalTurns`, `timelineSummary`) |
| `POST` | `/api/auth/logout` | Bearer | Invalidates current Bearer session |

### Rate Limiting
* **Auth endpoints** (`/login`, `/register`, `/change-password`, `/account`): 15 req/min per client IP (`429 RATE_LIMITED`).
* **Guest creation** (`/guest`): 30 req/min per client IP.
* **General API** (`/api/*`, excluding `/health` & `/version`): 120 req/min per client IP.
* **Socket.IO Guards**: Per-IP connection cap (`MAX_SOCKETS_PER_IP`, default 25) + per-socket event limits (`room:create` 6/30s, `room:join` / `room:quick_play` 12/10s, `room:update_password` 8/30s).
* **Reverse Proxy Note**: Rate-limit IP extraction respects `TRUST_PROXY` (`req.ip`), never raw spoofable leftmost `X-Forwarded-For`.

### Custom Avatar Upload Constraints
* **Allowed for**: Registered member accounts only (`!user.isGuest`). Guests receive `403 ACCOUNT_REQUIRED_FOR_AVATAR`.
* **Formats**: `data:image/webp;base64,...`, `data:image/jpeg;base64,...`, `data:image/png;base64,...` (`image/svg+xml` is rejected with `400 AVATAR_INVALID`).
* **Size limit**: `<= 140,000` characters (~100 KB binary; client auto-crops to `192×192` WebP/JPEG).

---

## 2. Socket.IO Events

Connect with `io(url, { auth: { token } })`. Events with callbacks return `{ ok: boolean, error?: string, data?: T }`.

### Client → Server
| Event | Payload | Who | Description |
| :--- | :--- | :--- | :--- |
| `room:create` | `{ rules?, isPublic?, name?, password? }` | Any | Create a new room (optional 4–16 char password) |
| `room:quick_play` | — | Any | Create 4-player match vs 3 bots & start immediately |
| `room:join` | `{ code, password?, inviteToken? }` | Any | Join lobby, reconnect seat, or join as spectator (`inviteToken` from QR/invite link bypasses room PIN) |
| `room:leave` | — | Any | Leave current room |
| `room:update_rules` | `{ rules }` | Host (Lobby) | Update partial `HouseRules` (clamped server-side) |
| `room:update_visibility` | `{ isPublic }` | Host (Lobby) | Toggle public lobby listing |
| `room:update_password` | `{ password }` | Host (Lobby) | Set 4–16 char room password or `""` to remove (rotates `inviteToken`) |
| `room:toggle_ready` | — | Non-host (Lobby) | Toggle player Ready Check state |
| `room:nudge` | `{ targetPlayerId }` | Host (Lobby) | Nudge an unready human player (10s cooldown per target) |
| `room:update_name` | `{ name }` | Host (Lobby) | Rename room |
| `room:shuffle_seats` | — | Host (Lobby) | Randomize seat order |
| `room:transfer_host` | `{ targetPlayerId }` | Host (Lobby) | Transfer host crown to another human |
| `room:add_bot` | `{ difficulty }` | Host (Lobby) | Add AI bot (`easy \| medium \| hard`) |
| `room:update_bot_difficulty` | `{ targetPlayerId, difficulty }` | Host (Lobby) | Change bot difficulty |
| `room:remove_player` | `{ targetPlayerId }` | Host (Lobby) | Kick player/bot from lobby |
| `room:start` | `{ force? }` | Host (Lobby) | Start match (or force-start with `{ force: true }` when unready) |
| `room:rematch` | — | Host (Finished) | Start next round or new match |
| `room:return_lobby` | — | Host (Finished) | Return everyone to lobby |
| `room:toggle_pause` | — | Host (Playing) | Pause/Resume timers & bots |
| `room:end_game` | — | Host (Playing) | Cancel round without scoring & return to lobby |
| `room:close` | — | Host (Any) | Delete room permanently and disconnect all members |
| `room:kick_midgame` | `{ targetPlayerId }` | Host (Playing) | Kick human mid-game; bot takes over seat |
| `spectator:queue_next` | `{ wantsToJoin }` | Spectator | Queue for next round |
| `spectator:cheer` | `{ targetPlayerId: string \| null }` | Spectator | Cheer a player live (`cheerCounts`) or pass `null` to un-cheer |
| `spectator:predict` | `{ targetPlayerId }` | Spectator | Predict round winner once before any player reaches `<= 2` cards (+30 XP if correct) |
| `game:play_card` | `{ cardId, chosenColor? }` | Active Player | Play a single card |
| `game:play_cards` | `{ cardIds, chosenColor? }` | Active Player | Play Smart Combo number cards |
| `game:jump_in` | `{ cardId }` | Out-of-turn | Jump-In with exact color+value match |
| `game:toggle_autoplay` | `{ enabled }` | Seated Player | Toggle bot autopilot (if `allowAutoPlay` is ON) |
| `game:draw_card` | — | Active Player | Draw card(s) or accept penalty stack |
| `game:pass_turn` | — | Active Player | Pass after drawing non-chosen playable card |
| `game:choose_color` | `{ color }` | Active Player | Resolve Wild color prompt |
| `game:choose_swap` | `{ targetPlayerId }` | Active Player | Resolve `7` swap target |
| `game:choose_target4` | `{ color, targetPlayerId }` | Active Player | Resolve `Wild Target +4` color and victim |
| `game:wild4_response` | `{ action }` | Victim | `'accept'` or `'challenge'` Wild +4 |
| `game:call_uno` | — | Player | Call UNO (2 cards on turn, 1 card, multi-play combo / `discard_all` pre-call, or stackable `awaiting_wild4_response`) |
| `game:catch_uno` | `{ targetPlayerId }` | Any Player | Catch vulnerable player (+2 penalty) |
| `chat:send` | `{ text }` | Any in Room | Send chat message (800ms cooldown) |
| `emote:send` | `{ emoji }` | Any in Room | Send floating emoji (1200ms cooldown) |
| `taunt:send` | `{ phraseKey }` | Any in Room | Send comic speech bubble taunt (1500ms cooldown) |
| `soundboard:send` | `{ sound }` | Any in Room | Trigger party SFX (`airhorn \| rimshot \| applause \| dramatic`, 3000ms cooldown) |

### Server → Client
* `room:state` (`SanitizedRoomState`, includes `inviteToken`, `myRoundXp`, `myPredictedWinnerId`, `myPredictionResult`, `predictionWinners`, `oppositeCards`, `drawPileTopOpposite`, and post-match `game.matchHighlights`, `game.handHistory`, `game.timelineEvents`)
* `room:closed` (`{ reason: 'HOST_CLOSED' | 'KICKED' | 'ADMIN_CLOSED' | 'ROOM_EXPIRED' }`)
* `room:nudged` (`NudgeBurst`)
* `chat:message` (`ChatMessage`)
* `emote:burst` (`EmoteBurst`)
* `taunt:burst` (`TauntBurst`)
* `soundboard:burst` (`SoundboardBurst`)
* `game:sfx` (`{ sound: string }`)
* `session:taken_over` (`{ message: string }`)
* `server:announcement` (`{ message: string | null }`)
* `server:config` (`ServerPublicConfig` — live push when Admin updates policy)
* `rooms:changed` (debounced live signal when rooms are created, closed, or change status/presence)
