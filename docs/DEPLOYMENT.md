# Deployment & Operations Guide

## 1. Docker Compose Production Stack

`docker-compose.yml` provisions 3 services:
1. **`redis`** (`redis:7-alpine`): Runs with `--appendonly yes` and persists data to the named volume `redis_data`.
2. **`server`** (`Dockerfile.server`): Multi-stage Node 22 Alpine build exposing port `3001` internally with `/api/health` healthcheck.
3. **`web`** (`Dockerfile.web`): Multi-stage Vite build served by `nginx:1.27-alpine` on `${WEB_PORT:-8080}:80`, proxying `/api/` and `/socket.io/` to `server:3001` with `client_max_body_size 2m`.

```bash
# Start / rebuild in detached mode
docker compose up --build -d

# Tail logs
docker compose logs -f server web

# Stop stack (preserves redis_data volume)
docker compose down
```

---

## 2. Exposing Over HTTPS (Recommended for Public Play & PWA)

For mobile PWA installation and secure WebSocket (`wss://`) over the internet, place a TLS-terminating reverse proxy in front of `localhost:8080`:

* **Cloudflare Tunnel (`cloudflared`)**: Point tunnel ingress to `http://localhost:8080` — zero open firewall ports required.
* **Caddy**:
  ```caddyfile
  uno.example.com {
      reverse_proxy localhost:8080
  }
  ```

---

## 3. Redis AOF Backup & Restore

```bash
# Backup AOF & RDB files from the running container
docker compose exec redis redis-cli BGSAVE
docker cp uno-web-redis-1:/data ./redis-backup-$(date +%F)
```

---

## 4. Troubleshooting

| Symptom | Check / Resolution |
| :--- | :--- |
| **Port 8080 already in use** | Set `WEB_PORT=8090` in `.env` and restart `docker compose up -d`. |
| **502 Bad Gateway on `/api/`** | Check `docker compose ps` and `docker compose logs server` to ensure `redis` and `server` are healthy. |
| **QR / Invite link uses `localhost`** | Access the host via its LAN IP (e.g., `http://192.168.1.50:8080`) or domain name before copying the invite link. |
