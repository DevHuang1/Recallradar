#!/usr/bin/env bash
# Read-only preflight for deploying RecallRadar ASEAN (ai4sdg) on a shared VPS.
# Run on the VPS:  bash scripts/vps-preflight.sh
# It changes nothing. Use the "Suggested next step" at the end to pick the
# right reverse-proxy section in DEPLOY.md.
set -u

# Canonical host; the preview host shares the same app and proxy.
APP_HOST="${APP_HOST:-ai4sdg.huangbuilds.tech}"
PREVIEW_HOST="${PREVIEW_HOST:-recallradar.site}"
APP_PORT="${APP_PORT:-8080}"

if [ -t 1 ]; then BOLD=$'\033[1m'; RESET=$'\033[0m'; else BOLD=''; RESET=''; fi
section() { printf '\n%s== %s ==%s\n' "$BOLD" "$*" "$RESET"; }
have() { command -v "$1" >/dev/null 2>&1; }

PUBLIC_IP=""
DNS_IPS=""
PORT_BUSY=0
DOCKER_PROXY=""
CADDY_HOST=0
NGINX_HOST=0
APACHE_HOST=0
TRAEFIK_HOST=0

section "Host"
uname -srm 2>/dev/null || true
if [ -r /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "${PRETTY_NAME:-Linux}"
fi
have uptime && uptime || true

echo "memory:"
if have free; then free -h; else echo "  (free not available)"; fi

echo "disk (/opt):"
have df && df -h /opt 2>/dev/null || true

section "Docker"
if have docker; then
  docker --version 2>/dev/null || true
  if docker compose version >/dev/null 2>&1; then
    docker compose version 2>/dev/null || true
  elif have docker-compose; then
    docker-compose --version 2>/dev/null || true
  else
    echo "docker compose plugin NOT found"
  fi

  echo
  echo "running containers:"
  docker ps --format '  {{.Names}} | {{.Image}} | {{.Ports}}' 2>/dev/null \
    || echo "  (cannot query Docker; run with sudo or add your user to the docker group)"

  echo
  DOCKER_PROXY=$(docker ps --format '{{.Names}} | {{.Image}} | {{.Ports}}' 2>/dev/null \
    | grep -Ei 'caddy|nginx|traefik|apache|proxy' | head -n 1 || true)
  if [ -n "$DOCKER_PROXY" ]; then
    echo "proxy-like container:"
    echo "  $DOCKER_PROXY"
  else
    echo "no proxy-like container found"
  fi
else
  echo "docker NOT installed"
fi

section "Listening ports (80, 443, $APP_PORT)"
if have ss; then
  ss -lntp 2>/dev/null | grep -E ":(80|443|$APP_PORT)[[:space:]]" || echo "  nothing matched"
elif have netstat; then
  netstat -lntp 2>/dev/null | grep -E ":(80|443|$APP_PORT)[[:space:]]" || echo "  nothing matched"
else
  echo "  ss/netstat not available"
fi
if have ss && ss -lnt 2>/dev/null | grep -Eq ":$APP_PORT[[:space:]]"; then
  PORT_BUSY=1
fi

section "Host reverse proxies"
if have systemctl; then
  for svc in caddy nginx apache2 httpd traefik; do
    state=$(systemctl is-active "$svc" 2>/dev/null || true)
    if [ -n "$state" ]; then
      printf '  %-9s %s\n' "$svc" "$state"
    fi
  done
  systemctl is-active --quiet caddy 2>/dev/null && CADDY_HOST=1
  systemctl is-active --quiet nginx 2>/dev/null && NGINX_HOST=1
  systemctl is-active --quiet apache2 2>/dev/null && APACHE_HOST=1
  systemctl is-active --quiet httpd 2>/dev/null && APACHE_HOST=1
  systemctl is-active --quiet traefik 2>/dev/null && TRAEFIK_HOST=1
else
  echo "  systemctl not available"
fi

section "Proxy configs found"
found=0
for f in \
  /etc/caddy/Caddyfile \
  /etc/nginx/nginx.conf \
  /etc/apache2/apache2.conf \
  /etc/httpd/conf/httpd.conf \
  /etc/traefik/traefik.yml \
  /etc/traefik/traefik.toml \
  /usr/local/etc/traefik/traefik.yml; do
  if [ -e "$f" ]; then
    echo "  $f"
    found=1
  fi
done
[ "$found" = 0 ] && echo "  none of the common paths exist"
if [ -d /etc/nginx/sites-enabled ]; then
  echo "  nginx sites-enabled:"
  ls -1 /etc/nginx/sites-enabled 2>/dev/null | sed 's/^/    /'
fi
if [ -d /etc/caddy/conf.d ]; then
  echo "  caddy conf.d:"
  ls -1 /etc/caddy/conf.d 2>/dev/null | sed 's/^/    /'
fi

if have docker; then
  section "Docker networks"
  docker network ls --format '  {{.Name}} ({{.Driver}})' 2>/dev/null \
    || echo "  (cannot query Docker without sudo)"
fi

section "Firewall"
if have ufw; then
  ufw status 2>/dev/null | sed -n '1,10p' || true
fi
if have firewall-cmd && firewall-cmd --state >/dev/null 2>&1; then
  echo "firewalld: $(firewall-cmd --state 2>/dev/null)"
  firewall-cmd --list-services 2>/dev/null | sed 's/^/  services: /'
fi
if have nft; then
  echo "nftables: $(nft list ruleset 2>/dev/null | wc -l | tr -d ' ') lines loaded"
fi

section "DNS and public IP"
if have dig; then
  DNS_IPS=$(dig +short A "$APP_HOST" @1.1.1.1 2>/dev/null | grep -E '^[0-9.]+$' || true)
elif have getent; then
  DNS_IPS=$(getent ahostsv4 "$APP_HOST" 2>/dev/null | awk '{print $1}' | sort -u || true)
fi
if [ -n "$DNS_IPS" ]; then
  echo "  $APP_HOST A -> $(printf '%s' "$DNS_IPS" | tr '\n' ' ')"
else
  echo "  $APP_HOST has no A record yet (or dig/getent unavailable)"
fi
PREVIEW_IPS=""
if [ -n "$PREVIEW_HOST" ]; then
  if have dig; then
    PREVIEW_IPS=$(dig +short A "$PREVIEW_HOST" @1.1.1.1 2>/dev/null | grep -E '^[0-9.]+$' || true)
  elif have getent; then
    PREVIEW_IPS=$(getent ahostsv4 "$PREVIEW_HOST" 2>/dev/null | awk '{print $1}' | sort -u || true)
  fi
  if [ -n "$PREVIEW_IPS" ]; then
    echo "  $PREVIEW_HOST A -> $(printf '%s' "$PREVIEW_IPS" | tr '\n' ' ')"
  else
    echo "  $PREVIEW_HOST has no A record yet (or dig/getent unavailable)"
  fi
fi
if have curl; then
  PUBLIC_IP=$(curl -4 -fsS --max-time 6 https://api.ipify.org 2>/dev/null || true)
fi
echo "  this VPS public IPv4: ${PUBLIC_IP:-unknown}"
if have ip; then
  echo "  local IPv4:"
  ip -4 addr show scope global 2>/dev/null | awk '/inet /{print "    "$2}'
fi

section "Existing apps in /opt"
ls -la /opt 2>/dev/null || echo "  cannot read /opt (try sudo)"

section "Suggested next step"
if [ -n "$DOCKER_PROXY" ]; then
  echo "  Dockerized reverse proxy detected."
  echo "  → DEPLOY.md section 6C: join its network and use ai4sdg-app:8080."
elif [ "$CADDY_HOST" = 1 ]; then
  echo "  Host Caddy detected."
  echo "  → DEPLOY.md section 6A: use deploy/Caddyfile.ai4sdg (automatic HTTPS)."
elif [ "$NGINX_HOST" = 1 ]; then
  echo "  Host nginx detected."
  echo "  → DEPLOY.md section 6B: use deploy/nginx-ai4sdg.conf, then certbot."
elif [ "$APACHE_HOST" = 1 ]; then
  echo "  Host Apache detected."
  echo "  → DEPLOY.md section 6D: use deploy/apache-ai4sdg.conf, then certbot."
elif [ "$TRAEFIK_HOST" = 1 ]; then
  echo "  Host Traefik detected."
  echo "  → Adapt deploy/docker-compose.traefik.yml."
else
  echo "  No reverse proxy detected."
  echo "  Easiest path: install Caddy (automatic HTTPS) and use deploy/Caddyfile.ai4sdg."
fi

if [ "$PORT_BUSY" = 1 ]; then
  echo
  echo "  NOTE: port $APP_PORT is already in use."
  echo "  Set APP_PORT=8081 (or another free port) in /opt/ai4sdg/.env."
fi

if [ -n "$PUBLIC_IP" ] && [ -n "$DNS_IPS" ] && ! printf '%s\n' "$DNS_IPS" | grep -qx "$PUBLIC_IP"; then
  echo
  echo "  NOTE: DNS for $APP_HOST does not point at this VPS yet."
  echo "  Add/update the A record, then wait for propagation."
fi
if [ -n "$PUBLIC_IP" ] && [ -n "$PREVIEW_HOST" ] && [ -z "$PREVIEW_IPS" ]; then
  echo
  echo "  NOTE: $PREVIEW_HOST has no A record yet."
  echo "  Add it before requesting a certificate for the preview hostname."
elif [ -n "$PUBLIC_IP" ] && [ -n "$PREVIEW_IPS" ] && ! printf '%s\n' "$PREVIEW_IPS" | grep -qx "$PUBLIC_IP"; then
  echo
  echo "  NOTE: DNS for $PREVIEW_HOST does not point at this VPS yet."
  echo "  Add/update the A record, then wait for propagation."
fi
