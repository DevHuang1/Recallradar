# Deploy ASEAN public tools to the shared VPS

**Target:** <https://recallradar.site>  
**Server directory:** `/opt/ai4sdg`  
**Container:** `ai4sdg-app` on `127.0.0.1:8080`  
**TLS / ports 80 + 443:** handled by the reverse proxy that is already on the VPS.

> **Do not run `docker compose up` with the repo's `docker-compose.yml` on this VPS.**
> Its bundled Caddy service binds ports 80 and 443 and would conflict with the
> other apps. Use `docker-compose.prod.yml` instead. It publishes the app only
> on loopback and leaves the public ports alone.

The app is a single Rust binary that serves the API and the web PWA from
`frontend/`. `data/` is mounted as a volume so ops state and citizen reports
survive rebuilds. Production Compose also runs a private PostgreSQL container
for report and audit persistence; PostgreSQL is not published on a host port.

---

## 1. DNS

At the registrar for `recallradar.site`, add:

| Type | Name | Value           | TTL               |
|------|------|-----------------|-------------------|
| A    | `@`  | `YOUR_VPS_IPV4` | 300 while testing |

Only add an `AAAA` record after confirming `curl -6` reaches ports 80 and 443
on the same VPS — a stale IPv6 record makes Let's Encrypt prefer an unreachable
address and fail certificate issuance.

Verify from your Mac:

```bash
dig +short A recallradar.site @1.1.1.1
```

It must print the VPS IP before you request a certificate.

**Cloudflare users:** keep the record **DNS only** (grey cloud) with SSL/TLS
set to **Full (strict)**. Turning the orange cloud on breaks Caddy's
TLS-ALPN-01 renewal unless you configure DNS-01 or a rule that bypasses
`/.well-known/acme-challenge/*` over HTTP; "Always Use HTTPS" also breaks
HTTP-01 fallback, and "Flexible" causes redirect loops.

---

## 2. Upload the project

From your Mac, in this repository:

```bash
bash scripts/upload-to-vps.sh root@YOUR_VPS_IPV4
```

Replace `root@…` with your real SSH user/host. The script:

- creates `/opt/ai4sdg` (with `sudo` when necessary),
- uploads the code, excluding `.env`, `target/`, `.git/`, `node_modules/`,
- never overwrites a server-side `.env`,
- preserves `data/admin_state.json`, `data/record_reports.json` and
  `data/sync_status.json`,
- seeds `.env` from `deploy/env.production.example` on the first upload.

Custom SSH port or directory:

```bash
SSH_PORT=2222 bash scripts/upload-to-vps.sh deploy@vps.example.com /opt/ai4sdg
```

Manual alternative:

```bash
ssh root@YOUR_VPS_IPV4 'mkdir -p /opt/ai4sdg'
rsync -azh --exclude '.env' --exclude 'target/' --exclude '.git/' \
  --exclude 'node_modules/' --include='data/asean_recalls.json' --exclude='data/*' ./ root@YOUR_VPS_IPV4:/opt/ai4sdg/
```

---

## 3. See what is already running

SSH in and run the read-only preflight:

```bash
ssh root@YOUR_VPS_IPV4
cd /opt/ai4sdg
bash scripts/vps-preflight.sh
```

It reports Docker, listening ports, the existing proxy (Caddy / nginx / Apache /
Traefik / Dockerized), firewalls, DNS and other apps in `/opt`. The last lines
tell you which option in **section 6** to use.

---

## 4. Configure the environment

```bash
cd /opt/ai4sdg
nano .env
```

Set at minimum:

```dotenv
PUBLIC_BASE_URL=https://recallradar.site
ADMIN_TOKEN=replace-with-a-long-random-token
DATA_MODE=demo
APP_PORT=8080
POSTGRES_DB=ai4sdg
POSTGRES_USER=ai4sdg_app
POSTGRES_PASSWORD=replace-with-output-of-openssl-rand-hex-32
DATABASE_URL=postgres://ai4sdg_app:replace-with-output-of-openssl-rand-hex-32@db:5432/ai4sdg
```

Use the same value for `POSTGRES_PASSWORD` and the password in
`DATABASE_URL`. The app runs SQLx migrations automatically when
`DATABASE_URL` is present. Without `DATABASE_URL`, local development retains
the JSON report fallback.

Generate the admin token directly:

```bash
sed -i "s|^ADMIN_TOKEN=.*|ADMIN_TOKEN=$(openssl rand -hex 24)|" .env
chmod 600 .env
```

Notes:

- `PORT=8080` stays fixed; it is the port **inside** the container.
- `APP_PORT` is the **host** loopback port. If 8080 is already used on the VPS,
  set `APP_PORT=8081` (or another free port) and use the same port in the proxy.
- `GROQ_API_KEY` is optional. Without it, deterministic matching, presets and
  offline fallbacks still work.
- Keep `DATA_MODE=demo` until a real scraper writes
  `data/live_recalls.json` and `data/sync_status.json`.
- The upload helper preserves server-side snapshots, passports, audit events and
  sign-offs. To activate an immutable snapshot on the server, run
  `python3 scripts/snapshot.py build ... --activate` there and restart or reload
  the app.
- **Git-pull data deploys:** the repository includes a compressed snapshot
  bundle in `deploy/bundled-snapshot/`. On container start,
  `deploy/start-app.sh` runs `scripts/activate_bundled_snapshot.py`. It verifies
  the manifest id, SHA-256, byte size and row count, then activates the bundled
  snapshot only when it is newer than the server's active manifest. A
  `git pull --ff-only` followed by
  `docker compose -f docker-compose.prod.yml up -d --build` updates both code
  and recall data without overwriting later server-side correction manifests.
- `.env` contains secrets. Leave it at mode `600` and never commit it.

---

## 5. Build and start the app

If Docker is not installed:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# log out and back in (or use sudo for the docker commands below)
```

Start the production compose file:

```bash
cd /opt/ai4sdg
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
docker logs --tail 50 ai4sdg-app
docker logs --tail 50 ai4sdg-db
```

First build compiles Rust and can take 5–15 minutes. Verify locally on the VPS:

```bash
curl -fsS http://127.0.0.1:8080/api/health
```

Look for `"status":"ok"` and `"records_loaded"` greater than zero. Do not open
port 8080 publicly — the reverse proxy is the only public entry point.

Back up PostgreSQL and the JSON data volume from the VPS host:

```bash
chmod 700 scripts/backup-vps-data.sh scripts/restore-postgres-backup.sh
scripts/backup-vps-data.sh
```

After the first PostgreSQL start, import any reports collected by the pilot
before this migration:

```bash
chmod 700 scripts/import-json-reports.sh
scripts/import-json-reports.sh
```

The importer is idempotent and preserves existing database rows.

The helper retains 14 days locally. Copy at least one backup off the VPS and
test a restore before relying on it. Restore a selected PostgreSQL dump with:

```bash
scripts/restore-postgres-backup.sh /opt/backups/ai4sdg/postgres-YYYYMMDDTHHMMSSZ.dump
```

The restore helper requires an explicit `RESTORE` confirmation because it
replaces database contents.

---

## 6. Point the domain at the app

Pick **one** option based on the preflight output.

### 6A. Caddy running on the host (easiest, automatic HTTPS)

**First-time install only** (no existing RecallRadar vhost):

```bash
cd /opt/ai4sdg
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.$(date +%F)
sudo tee -a /etc/caddy/Caddyfile < deploy/Caddyfile.ai4sdg
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
sudo journalctl -u caddy -n 30 --no-pager
```

If your Caddyfile imports a conf.d directory, copy the snippet there instead:

```bash
sudo cp deploy/Caddyfile.ai4sdg /etc/caddy/conf.d/recallradar.caddy
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

**Already-live host:** do **not** append `deploy/Caddyfile.ai4sdg` — that would
create a duplicate site block and Caddy fails with `ambiguous site definition`.
Find the active config and back up that exact file before editing its site
address line to `recallradar.site {`:

```bash
systemctl cat caddy
grep -Rni 'ai4sdg\.huangbuilds\.tech\|recallradar\.site' /etc/caddy/
# Set CFG to the exact file shown by grep (main Caddyfile or conf.d/*.caddy):
CFG=/etc/caddy/Caddyfile   # or /etc/caddy/conf.d/ai4sdg.caddy
sudo cp "$CFG" "${CFG}.bak.$(date +%Y%m%dT%H%M%SZ)"
# Edit the site address line in "$CFG" to: recallradar.site {
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
sudo journalctl -u caddy -n 40 --no-pager
```

Caddy obtains and renews the Let's Encrypt certificate automatically.
`caddy validate` checks syntax only — prove issuance with the SAN check in
section 8.

Keep `CORS_ORIGIN` empty: the frontend calls its own origin, so live mode needs
no cross-origin allowance (`CORS_ORIGIN` only takes effect in `live`; `demo`
mode installs a permissive CORS layer in `src/http.rs`). `localStorage` is
origin-scoped and there is no cabinet export/import, so saved checks, prefs
and consent from `ai4sdg.huangbuilds.tech` do not carry over to
`recallradar.site`; users start a fresh cabinet. Shares and Evidence Passport
links use `location.origin`, and bot reply links use `PUBLIC_BASE_URL` — set
it to `https://recallradar.site` and repoint the LINE/Viber webhooks.

### 6B. nginx running on the host

```bash
cd /opt/ai4sdg
sudo cp deploy/nginx-ai4sdg.conf /etc/nginx/sites-available/recallradar.site
sudo ln -sfn /etc/nginx/sites-available/recallradar.site \
  /etc/nginx/sites-enabled/recallradar.site
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d recallradar.site
```

On RHEL/AlmaLinux, copy to `/etc/nginx/conf.d/ai4sdg.conf` instead of using
`sites-available`, then `sudo nginx -t && sudo systemctl reload nginx` and run
certbot.

The config already raises the upload limit to 16 MB (the app accepts 12 MB
label screenshots) and sets a 120 s proxy timeout for OCR.

### 6C. Reverse proxy running in Docker

Find the proxy container and its network:

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'
docker network ls
docker inspect <proxy-container> \
  --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{"\n"}}{{end}}'
```

Attach the app to that network:

```bash
docker network connect <proxy-network> ai4sdg-app
```

That manual connection is lost when the app container is recreated. To keep it,
add the override to every start/update:

```bash
PROXY_NETWORK=<proxy-network> \
  docker compose -f docker-compose.prod.yml \
                 -f deploy/docker-compose.proxy-network.yml up -d --build
```

**Caddy container:** find its mounted Caddyfile:

```bash
docker inspect <caddy-container> \
  --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
```

Add this block to the host file that is mounted as its Caddyfile:

```caddyfile
recallradar.site {
	encode zstd gzip
	reverse_proxy ai4sdg-app:8080
}
```

**nginx container:** set `server_name recallradar.site;`
on its server block and issue a certificate for `recallradar.site` with the
proxy's ACME tooling, then add this `location /`:

```nginx
client_max_body_size 16m;

location / {
    proxy_pass http://ai4sdg-app:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
}
```

Reload the proxy:

```bash
docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile
# or
docker exec <nginx-container> nginx -t && docker exec <nginx-container> nginx -s reload
```

**Traefik:** use the overlay and adjust the network, entrypoint and certificate
resolver names to match the existing Traefik:

```bash
PROXY_NETWORK=<traefik-network> \
  docker compose -f docker-compose.prod.yml \
                 -f deploy/docker-compose.traefik.yml up -d --build
```

After recreating `ai4sdg-app`, reload a Dockerized proxy so it re-resolves the
container IP.

### 6D. Apache running on the host

```bash
cd /opt/ai4sdg
sudo a2enmod proxy proxy_http
sudo cp deploy/apache-ai4sdg.conf /etc/apache2/sites-available/recallradar.site.conf
sudo a2ensite recallradar.site
sudo apachectl configtest
sudo systemctl reload apache2
sudo certbot --apache -d recallradar.site
```

### 6E. Control panel (CloudPanel, aaPanel, CyberPanel, Plesk)

Add a site for `recallradar.site`, create a reverse proxy to
`http://127.0.0.1:8080`, raise the upload limit to 16 MB, and issue a Let's
Encrypt certificate from the panel.

### 6F. Retire the old hostname

Only after `recallradar.site` is verified (section 8), repoint the LINE/Viber
webhooks in their consoles to `https://recallradar.site/api/bots/line` and
`/api/bots/viber`, confirm bot replies link to `recallradar.site`, then remove
the old `ai4sdg` A/AAAA record at the `huangbuilds.tech` DNS provider and
disable/delete its vhost and certificate, then reload the proxy:

- Caddy: remove `ai4sdg.huangbuilds.tech` from the site address line and
  `sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy`.
- nginx: `sudo rm /etc/nginx/sites-enabled/ai4sdg.huangbuilds.tech`,
  `sudo nginx -t && sudo systemctl reload nginx`, and
  `sudo certbot delete --cert-name ai4sdg.huangbuilds.tech` if a cert was issued.
- Apache: `sudo a2dissite ai4sdg.huangbuilds.tech`,
  `sudo systemctl reload apache2`, and
  `sudo certbot delete --cert-name ai4sdg.huangbuilds.tech` if a cert was issued.

Saved checks, prefs and
consent are origin-scoped in `localStorage` and do **not** carry over; old
shared passport links die with the old host (passport codes still resolve at
`https://recallradar.site/p/:code`).

---

## 7. Firewall

Only 80 and 443 need to be public:

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw status
```

Do **not** open 8080. The compose file binds it to `127.0.0.1` only. If the
z.com control panel has its own firewall, allow 80/443 there too.

---

## 8. Verify the deployment

Open the host root and verify RecallRadar: scan or type a seeded product name (for example *GlowPure Whitening Night Cream*), confirm the result shows evidence and source links, and open `/sources` to confirm the intended manifest and source status. Set a strong `ADMIN_TOKEN`; the default `dev-admin` is for local development only. In live mode `/api/readiness` passes when a verified active manifest (or `data/live_recalls.json`) is loaded, a usable `ADMIN_TOKEN` is set, and either `data/sync_status.json` is healthy or absent with a verified manifest; a present-but-unhealthy sync file returns HTTP 503. There is no shipped web ops console; use `/api/admin/*` with the `X-Admin-Token` header.



From your Mac:

```bash
curl -I https://recallradar.site
curl -fsS https://recallradar.site/api/health | python3 -m json.tool
curl -fsS https://recallradar.site/api/meta | python3 -m json.tool
curl -fsS https://recallradar.site/api/readiness | python3 -m json.tool
```

Expected: HTTP 200, `"status": "ok"` on `/api/health`, the record count and
manifest id in `meta`, and `"status": "ready_for_preflight"` on
`/api/readiness` in live mode. Certificate issuance is asynchronous — poll for
up to a few minutes if the SAN check fails right after reload:

```bash
openssl s_client -connect recallradar.site:443 -servername recallradar.site </dev/null 2>/dev/null | openssl x509 -noout -ext subjectAltName
```

Confirm the SAN contains `DNS:recallradar.site`, and that all 23 root-relative
paths in `frontend/sw.js` `ASSETS` return 200 (the service worker installs
atomically and registration errors are silent). On the VPS, confirm the app
advertises the new origin (do not print other `.env` values):

```bash
grep -n '^PUBLIC_BASE_URL=' /opt/ai4sdg/.env
# Expect: PUBLIC_BASE_URL=https://recallradar.site
# The app reads .env at startup, so recreate the container after editing it:
cd /opt/ai4sdg && docker compose -f docker-compose.prod.yml up -d --force-recreate
curl -fsS -X POST https://recallradar.site/api/bots/preview \
  -H 'Content-Type: application/json' -d '{"text":"hello"}' | grep -o 'https://recallradar.site'
```

After retiring the old host (section 6F), `curl -I https://ai4sdg.huangbuilds.tech`
must fail to resolve, and `curl -fsS https://recallradar.site/api/bots/health`
must still return ok. Then open:

- App: <https://recallradar.site>
- Source health: <https://recallradar.site/sources>
- Admin API: `/api/admin/*` on the host with `X-Admin-Token: $ADMIN_TOKEN` (no web console page)
- LINE webhook: `https://recallradar.site/api/bots/line`
- Viber webhook: `https://recallradar.site/api/bots/viber`

---

## 9. Updates and backups

Deploy a new version:

```bash
bash scripts/upload-to-vps.sh root@YOUR_VPS_IPV4
ssh root@YOUR_VPS_IPV4 \
  'cd /opt/ai4sdg && docker compose -f docker-compose.prod.yml up -d --build'
```

If the reverse proxy is a Docker container, include the network override so the
recreated app stays reachable:

```bash
ssh root@YOUR_VPS_IPV4 \
  'cd /opt/ai4sdg && PROXY_NETWORK=<proxy-network> \
   docker compose -f docker-compose.prod.yml \
                  -f deploy/docker-compose.proxy-network.yml up -d --build'
```

Back up data and secrets:

```bash
ssh root@YOUR_VPS_IPV4 \
  'tar czf /root/ai4sdg-$(date +%F).tgz -C /opt/ai4sdg .env data'
```

Useful commands:

```bash
cd /opt/ai4sdg
docker compose -f docker-compose.prod.yml logs -f
docker compose -f docker-compose.prod.yml restart
docker compose -f docker-compose.prod.yml down
```

---

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| `port is already allocated` | Set `APP_PORT=8081` in `.env`, re-run compose, update the proxy target |
| `502 Bad Gateway` | `docker logs ai4sdg-app`; confirm `curl http://127.0.0.1:8080/api/health` works |
| `413 Request Entity Too Large` | Raise proxy body limit: nginx `client_max_body_size 16m`, Apache `LimitRequestBody 16777216` |
| Certificate not issued | DNS must point at the VPS; port 80 must be reachable; check `journalctl -u caddy` or `certbot` output; disable Cloudflare proxy until issued |
| Docker permission denied | `sudo usermod -aG docker "$USER"` then log out/in, or prefix commands with `sudo` |
| Build killed / out of memory | Add swap (below) or build on a larger machine |
| `docker compose` not found | Install the Compose plugin: `sudo apt install docker-compose-plugin` (or use `docker-compose`) |
| Wrong admin token | Read `/opt/ai4sdg/.env`, then restart the container |
| Changes not visible | `docker compose -f docker-compose.prod.yml up -d --build`; hard-refresh the PWA |

Add swap on a small VPS (only if the build is killed):

```bash
sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## Load balancing and multiple replicas

The server is stateless per request (no accounts, no server-side sessions);
chat history and cabinet data live on citizens' devices. To run more than
one replica behind a load balancer:

- **Health checks:** use `GET /healthz` for liveness (cheap, no state
  access) and `GET /api/readiness` for deployment preflight (snapshot,
  sync status, admin token). Remove replicas from rotation on non-200.
- **Shared state:** replicas must share the `data/` directory (shared
  volume) for the JSON stores, **or** set `DATABASE_URL` so record reports
  use PostgreSQL. JSON writes are serialized across processes with
  advisory file locks plus save-time merge, and the in-memory registry
  auto-reloads within ~5s when another replica activates a new snapshot
  manifest — no sticky sessions are required for citizen traffic.
- **Behind a proxy:** set `TRUST_PROXY=1` so per-IP rate limiting uses
  `X-Forwarded-For` instead of the proxy's address. `Strict-Transport-Security`
  is sent automatically when `X-Forwarded-Proto: https` is present.
- **Rolling deploys:** the server drains in-flight requests on SIGTERM
  (bounded by the 60s API request timeout), so stops are safe mid-flight.
- **Limits are per replica:** expensive endpoints allow 4 concurrent
  executions and burst 10 requests/min per client IP per replica;
  aggregate capacity scales with replica count.
- **Admin traffic:** ops mutations refresh state from disk before writing,
  but still avoid simultaneous admin writes from two consoles.

---

## Security checklist

- [ ] `ADMIN_TOKEN` replaced with `openssl rand -hex 24`
- [ ] `.env` is mode `600` and not in git
- [ ] 8080 is bound to `127.0.0.1` only
- [ ] Only 80/443 are open in the firewall
- [ ] HTTPS works and HTTP redirects to HTTPS
- [ ] `data/` backups are scheduled
- [ ] `GROQ_API_KEY` (if used) has spending limits
