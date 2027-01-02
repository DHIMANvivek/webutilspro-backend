#!/usr/bin/env bash
# Sets up the WebUtilsPro API on the Ubuntu server. Safe to run again.
#
#   git clone -b main https://github.com/DHIMANvivek/webutilspro-backend
#   bash webutilspro-backend/setup-server.sh
#
# Settings: upload webutilspro-backend.env (and optionally firebase.json) to the
# home folder first. They are moved into .env, and no secret is ever printed.
#
# It only touches this folder, the PM2 app webutilspro-api, the nginx site for
# the server's IP address and, on small servers, a swap file. Other projects and
# PM2 apps are left alone.
set -euo pipefail

APP=webutilspro-api
# The API has no domain. DEPLOY.md explains the certificate for the IP address.
HOST=141.148.206.42
PORT=4000
REPO_SSH=git@github.com:DHIMANvivek/webutilspro-backend.git

say()  { printf '\n== %s\n' "$*"; }
ok()   { printf 'OK    %s\n' "$*"; }
warn() { printf 'NOTE  %s\n' "$*"; }
fail() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }
code() { curl -s -o /dev/null -m 8 -w '%{http_code}' "$@" || true; }

[ "$(id -u)" -ne 0 ] || fail "run this as the ubuntu user, without sudo."
cd "$(dirname "$(readlink -f "$0")")"

say "1/7 Tools"
for tool in node npm pm2 nginx curl git; do
    command -v "$tool" >/dev/null || fail "$tool is not installed."
done
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=6)?0:1)' ||
    fail "Node $(node -v) is too old. Version 20.6 or newer is needed."
ok "Node $(node -v)"

say "2/7 Settings"
if [ -f "$HOME/webutilspro-backend.env" ]; then
    mv "$HOME/webutilspro-backend.env" .env
    ok "moved the uploaded settings into place"
fi
[ -s .env ] || fail "no settings found. Upload webutilspro-backend.env to $HOME first."
sed -i 's/\r$//' .env
chmod 600 .env
if [ -f "$HOME/firebase.json" ]; then
    node -e '
        const fs = require("fs");
        const key = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        if (key.type !== "service_account" || !key.private_key) throw new Error("not a service account key");
        const lines = fs.readFileSync(".env", "utf8").split("\n").filter(l => !l.startsWith("FIREBASE_SERVICE_ACCOUNT="));
        while (lines.length && !lines[lines.length - 1]) lines.pop();
        lines.push("FIREBASE_SERVICE_ACCOUNT=\u0027" + JSON.stringify(key) + "\u0027", "");
        fs.writeFileSync(".env", lines.join("\n"), { mode: 0o600 });
    ' "$HOME/firebase.json" 2>/dev/null || fail "firebase.json is not a valid Firebase service account key."
    rm -f "$HOME/firebase.json"
    ok "added the Firebase key"
fi
grep -qE '^MONGODB_URI=mongodb(\+srv)?://.+' .env || fail "MONGODB_URI is empty or is not a mongodb:// address."
if grep -qE '^MONGODB_URI=.*<[^>]*>' .env; then fail "MONGODB_URI still contains a <placeholder>. Put the real password there."; fi
for key in SESSION_SECRET ADMIN_SECRET; do
    grep -qE "^$key=.{32,}" .env || fail "$key is missing or too short."
done
if grep -qE '^MCP_TESTER_ENABLED=true' .env; then fail "MCP_TESTER_ENABLED must not be true on a public server."; fi
for key in HUGGINGFACE_API_KEY FIREBASE_SERVICE_ACCOUNT; do
    grep -qE "^$key=.+" .env || warn "$key is not set, so the feature that uses it stays off."
done
ok "settings look complete"

say "3/7 Memory"
if [ "$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)" -lt 1900 ] && [ -z "$(swapon --show --noheadings)" ]; then
    [ "$(df --output=avail -m / | tail -1)" -gt 5000 ] || fail "not enough free disk space for a 2 GB swap file."
    [ ! -e /swapfile ] || fail "/swapfile exists but is not in use. Look at it before continuing."
    sudo fallocate -l 2G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile >/dev/null
    sudo swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
    ok "added 2 GB of swap"
else
    ok "no swap file needed"
fi

say "4/7 Packages (this can take a few minutes)"
npm ci --omit=dev --no-audit --no-fund --loglevel=error
mkdir -p logs
ok "packages installed"

say "5/7 App"
pm2 delete "$APP" >/dev/null 2>&1 || true
sleep 1
if sudo ss -Hltnp "sport = :$PORT" | grep -q .; then
    owner=$(sudo ss -Hltnp "sport = :$PORT" | grep -oE '"[^"]+",pid=[0-9]+' | sort -u | tr '\n' ' ' || true)
    fail "port $PORT is used by another program (${owner:-name unknown}). It was not touched. Move it to another port first."
fi
: > logs/error.log
pm2 start ecosystem.config.js >/dev/null
for _ in $(seq 1 45); do
    [ "$(code "http://127.0.0.1:$PORT/api/health")" = 200 ] && break
    sleep 1
done
# The app quits when MongoDB cannot be reached, so make sure that it stays up.
sleep 12
if [ "$(code "http://127.0.0.1:$PORT/api/health")" != 200 ] ||
    [ "$(pm2 jlist | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s.slice(s.indexOf("[{"))).find(p=>p.name===process.argv[1]);console.log(a?a.pm2_env.restart_time:-1)})' "$APP")" != 0 ]; then
    grep -hoE 'Error connecting to MongoDB.*|Cannot find module.*|EADDRINUSE.*|FATAL.*|[A-Za-z]*Error: .*' logs/error.log |
        sed -E 's#://[^@ ]*@#://<hidden>@#g' | sort | uniq -c | sort -rn | head -8 || true
    pm2 stop "$APP" >/dev/null
    fail "the app does not stay up. The reason is above. If it is MongoDB, check the password and the Atlas Network Access list."
fi
ok "app is up and connected to MongoDB"

# The dangerous endpoint must stay closed.
if [ "$(code -X POST -H 'Content-Type: application/json' -d '{"command":"true"}' "http://127.0.0.1:$PORT/api/mcp/connect")" != 503 ]; then
    pm2 stop "$APP" >/dev/null
    fail "the MCP endpoint is open, so the app was stopped. Check that this is the latest code."
fi
ok "MCP endpoint is closed"
pm2 save >/dev/null
if [ "$(systemctl is-enabled "pm2-$USER" 2>/dev/null || true)" != enabled ]; then
    sudo env PATH="$PATH" "$(command -v pm2)" startup systemd -u "$USER" --hp "$HOME" >/dev/null
    pm2 save >/dev/null
fi
ok "app starts again after a reboot"

say "6/7 Web address"
# Another project could answer here too, so check for this app's own name.
routed_here() { curl -s -m 8 --connect-to "$HOST:443:127.0.0.1:443" "https://$HOST/" | grep -q '"name":"WebUtilsPro API"'; }
if ! routed_here; then
    mapfile -t sites < <(sudo grep -lRE "server_name[^;]*\b$HOST\b" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | xargs -r -n1 readlink -f | sort -u)
    [ "${#sites[@]}" -eq 1 ] || fail "found ${#sites[@]} nginx files for $HOST, expected 1. Nothing was changed: ${sites[*]:-none}"
    site=${sites[0]}
    others=$(sudo grep -oE '\bserver_name\s[^;]*' "$site" | sed -E 's/^server_name//' | tr -s ' \t' '\n' | grep -vxE "$HOST|" || true)
    [ -z "$others" ] || fail "$site also serves other names, so it was not changed: $(echo "$others" | tr '\n' ' ')"
    backup="/var/backups/nginx-$HOST-$(date +%Y%m%d-%H%M%S)"
    sudo cp "$site" "$backup"
    sudo sed -i -E "s#(proxy_pass\s+)https?://[^/;]+#\1http://127.0.0.1:$PORT#" "$site"
    if ! sudo nginx -t >/dev/null 2>&1; then
        sudo cp "$backup" "$site"
        fail "nginx refused the change, so the old file was put back."
    fi
    sudo systemctl reload nginx
    sleep 2
    routed_here || fail "nginx still does not reach the app. The old file is saved at $backup"
    ok "nginx now sends $HOST to this app"
else
    ok "$HOST already points to this app"
fi
ws=$(code -m 4 --http1.1 --connect-to "$HOST:443:127.0.0.1:443" -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
    -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' "https://$HOST/socket.io/?EIO=4&transport=websocket")
if [ "$ws" = 101 ]; then ok "live connections (WebSocket) work"; else warn "WebSocket check returned $ws. Sketch Board may be slower until nginx passes the Upgrade headers."; fi

say "7/7 GitHub"
# Use the server's deploy key when it works, so that pulls survive the repo going private.
if GIT_SSH_COMMAND='ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new' git ls-remote "$REPO_SSH" HEAD >/dev/null 2>&1; then
    git remote set-url origin "$REPO_SSH"
    ok "pulls use the server's deploy key"
else
    warn "the deploy key does not work, so pulls need the repo to stay public."
fi
ok "version $(git log -1 --format='%h %s')"

printf '\nALL DONE: https://%s is running WebUtilsPro.\n' "$HOST"
