# Deployment & Operations Guide

## 1. Docker Compose Production Stack

`docker-compose.yml` provisions 3 services:
1. **`redis`** (`redis:7-alpine`): Runs with `--appendonly yes --maxmemory 256mb --maxmemory-policy volatile-lru` and persists data to the named volume `redis_data`.
2. **`server`** (`Dockerfile.server`): Multi-stage Node 22 Alpine build (`npm prune --omit=dev`) exposing port `3001` internally with `127.0.0.1` `/api/health` healthcheck.
3. **`web`** (`Dockerfile.web`): Multi-stage Vite build (with vendor/route code-splitting and PWA icons `/icon-192.png`, `/icon-512.png`, `/icon-maskable-512.png`, `/apple-touch-icon.png`) served by `nginx:1.27-alpine` on `${WEB_BIND_HOST:-0.0.0.0}:${WEB_PORT:-8080}:80`, proxying `/api/` and `/socket.io/` to `server:3001` with `client_max_body_size 2m`, `proxy_buffering off` on `/socket.io/`, `X-Forwarded-Proto` preservation, `Content-Security-Policy` + security headers, `Cache-Control: no-store` on `index.html`, and immutable caching on `/assets/`.

```bash
# Start / rebuild in detached mode
docker compose up --build -d

# Tail logs
docker compose logs -f server web

# Stop stack (preserves redis_data volume)
docker compose down
```

---

## 2. Environment Variables & Room Auto-Cleanup (`.env`)

Configure server behavior in `.env` (copied from `.env.example`):

| Variable | Default | Description |
| :--- | :--- | :--- |
| `WEB_BIND_HOST` | `0.0.0.0` | Host interface bound by Container Nginx (`127.0.0.1` when a host reverse proxy sits in front) |
| `WEB_PORT` | `8080` | External port exposed by Container Nginx |
| `PORT` | `3001` | Internal Node.js server port |
| `REDIS_URL` | `redis://redis:6379` | Redis connection URL |
| `TRUST_PROXY` | `1` | Express `trust proxy` hop count (`1` = direct Docker, `2` = behind NPM/Nginx/Caddy, `3` = Cloudflare + Proxy) |
| `MAX_SOCKETS_PER_IP` | `25` | Max concurrent Socket.IO connections allowed per client IP |
| `CORS_ORIGIN` | *(empty)* | Allowed Origin(s) comma-separated (e.g. `https://uno.suraknet.space`); empty allows all origins |
| `BUILD_VERSION` | *(empty)* | Optional version string for live update banner detection |
| `DISCONNECT_GRACE_MS` | `15000` | Wait time (ms) before bot takes over a disconnected seat |
| `ALLOW_AVATAR_UPLOAD` | `true` | Allow new custom photo uploads (`false` preserves existing photos) |
| `ALLOW_GUEST_PLAY` | `true` | Allow guest sessions (`false` requires member login) |
| `ALLOW_REGISTRATION` | `true` | Allow new member account registrations (`false` returns `403 REGISTRATION_DISABLED`; existing members can still log in) |
| `ALLOW_ADMIN_POLICY_EDIT` | `true` | Allow Admin Panel to edit `.env` policy overrides on the web (`false` locks Policy UI as read-only and strictly enforces `.env` values while keeping room management & announcements active) |
| `MAX_PUBLIC_ROOMS` | `50` | Maximum concurrent public rooms |
| `EMPTY_LOBBY_TTL_SECONDS` | `30` | Auto-delete empty lobbies after N seconds with 0 online humans |
| `EMPTY_GAME_TTL_SECONDS` | `180` | Auto-delete empty active/finished games after N seconds with 0 online humans (hidden from public list immediately) |
| `IDLE_ROOM_TTL_SECONDS` | `1800` | Hard inactivity timeout (seconds) for any room |
| `ADMIN_USERNAMES` | *(empty)* | Comma-separated member usernames granted Admin room-cleanup & force-close UI controls |

---

## 3. Safe Reverse Proxy Deployment (HTTPS & Multi-Hop)

When running UNO Tabletop behind an HTTPS reverse proxy, set `TRUST_PROXY` accurately so all players do **not** share the proxy's IP in the rate limiter:

| Topology | `TRUST_PROXY` | `WEB_BIND_HOST` | `CORS_ORIGIN` |
| :--- | :--- | :--- | :--- |
| Direct Docker (`Client -> Container Nginx`) | `1` | `0.0.0.0` | *(optional)* |
| Host Proxy (`Client -> NPM/Nginx/Caddy -> Container Nginx`) | `2` | `127.0.0.1` (host proxy) or `0.0.0.0` (Docker NPM + firewall) | `https://uno.example.com` |
| CDN + Proxy (`Client -> Cloudflare -> NPM/Nginx -> Container Nginx`) | `3` | `127.0.0.1` / `0.0.0.0` + firewall | `https://uno.example.com` |

### Option A — Nginx Proxy Manager (NPM) in Docker (Recommended)
1. **In `.env`**:
   - Keep `WEB_BIND_HOST=0.0.0.0` and `WEB_PORT=8002` (do **not** use `127.0.0.1` if NPM runs inside another Docker container forwarding to host IP, and block port `8002` from public internet in your host firewall/UFW!).
   - Set `TRUST_PROXY=2` (or `3` if proxied through Cloudflare orange cloud) and `CORS_ORIGIN=https://uno.example.com`.
2. **In NPM Web UI (Proxy Host)**:
   - **Details**: Scheme `http`, Forward Hostname/IP `<host-docker-ip>` (or `uno-web-web-1` if on a shared Docker network), Forward Port `8002` (or `80` on shared network). Enable **WebSockets Support** and **Block Common Exploits**.
   - **SSL**: Enable **Force SSL** and **HTTP/2 Support**.
   - No custom Nginx locations are required — the container's `nginx.conf` preserves `X-Forwarded-Proto`, disables `/socket.io/` buffering, and adds `Content-Security-Policy` + security headers automatically.

*Optional zero-exposed-port setup*: add a `docker-compose.override.yml` joining NPM's external Docker network (`npm_default`) and point NPM directly to `http://uno-web-web-1:80`:
```yaml
services:
  web:
    networks:
      - default
      - npm_net
networks:
  npm_net:
    external: true
    name: nginx-proxy-manager_default
```

### Option B — Host Nginx / Caddy / Cloudflare Tunnel
* **Caddy**:
  ```caddyfile
  uno.example.com {
      reverse_proxy 127.0.0.1:8080
  }
  ```
* **Cloudflare Tunnel (`cloudflared`)**: Point tunnel ingress to `http://127.0.0.1:8080` and set `TRUST_PROXY=2` (or `3` if Nginx sits between `cloudflared` and Docker).

---

## 4. Redis AOF Backup & Restore

```bash
# Backup AOF & RDB files from the running container
docker compose exec redis redis-cli BGSAVE
docker cp uno-web-redis-1:/data ./redis-backup-$(date +%F)
```

---

## 5. Troubleshooting

| Symptom | Check / Resolution |
| :--- | :--- |
| **Port 8080 already in use** | Set `WEB_PORT=8090` in `.env` and restart `docker compose up -d`. |
| **502 Bad Gateway on `/api/`** | Check `docker compose ps` and `docker compose logs server` to ensure `redis` and `server` are healthy. |
| **QR / Invite link uses `localhost`** | Access the host via its LAN IP (e.g., `http://192.168.1.50:8080`) or domain name before copying the invite link. |
