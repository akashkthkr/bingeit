#!/usr/bin/env bash
# Builds a development package, installs it on the TV and launches it, then
# checks the engine answers from the laptop. TV and TARGET can be overridden.
#   npm run deploy               the current app
#   GL=1 npm run deploy          the WebGL app, as its own app beside the current one (scripts/app.sh)
#   GL=1 APP=main npm run deploy the WebGL screens in place of the current app
set -euo pipefail
cd "$(dirname "$0")/.."
TIZEN="$HOME/tizen-studio/tools/ide/bin/tizen"
SDB="$HOME/tizen-studio/tools/sdb"
TV="${TV:-192.168.0.10}"
TARGET="${TARGET:-QN85QN90BAFXZA}"
source scripts/app.sh

# GL=1: the WebGL screens drawn from a worker (docs/tv-rendering.md).
node scripts/build.mjs --dev ${GL:+--gl} --app "$APP"
# The debug bridge can drop the TV (or its server can stop): connect until the TV is listed.
for i in $(seq 1 5); do
  "$SDB" connect "$TV" >/dev/null 2>&1 || true
  "$SDB" devices | grep -q "^$TV" && break
  sleep 1
done
# A running service keeps the old code even after a reinstall: stop the app first (this app only).
"$SDB" shell "0 kill $PACKAGE" >/dev/null 2>&1 || true
(cd dist/app && "$TIZEN" package -t wgt -s bingeit -- . >/dev/null)
# The package file is named after the app's name, which may hold a space: install it under a plain one.
WGT="$PACKAGE.wgt"
(cd dist/app && mv -- *.wgt "$WGT")
"$TIZEN" install -n "$WGT" -t "$TARGET" -- dist/app | grep -q successfully || { echo "install failed"; exit 1; }
"$SDB" shell "0 was_execute $PACKAGE.BingeIt" >/dev/null
for i in $(seq 1 30); do
  body="$(curl -sf -m 2 "http://$TV:$PORT/api/health" || true)"
  # Fresh start only: an old instance would report a long uptime.
  if printf '%s' "$body" | python3 -c 'import json,sys; sys.exit(0 if json.load(sys.stdin)["uptimeSeconds"] < 120 else 1)' 2>/dev/null; then echo "engine: $body"; exit 0; fi
  sleep 1
done
echo "engine did not answer"; exit 1
