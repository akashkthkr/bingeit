#!/usr/bin/env bash
# Builds a development package, installs it on the TV and launches it, then
# checks the engine answers from the laptop. TV and TARGET can be overridden.
set -euo pipefail
cd "$(dirname "$0")/.."
TIZEN="$HOME/tizen-studio/tools/ide/bin/tizen"
SDB="$HOME/tizen-studio/tools/sdb"
TV="${TV:-192.168.0.10}"
TARGET="${TARGET:-QN85QN90BAFXZA}"

node scripts/build.mjs --dev
"$SDB" connect "$TV" >/dev/null 2>&1 || true
(cd dist/app && "$TIZEN" package -t wgt -s bingeit -- . >/dev/null)
"$TIZEN" install -n BingeIt.wgt -t "$TARGET" -- dist/app | grep -q successfully || { echo "install failed"; exit 1; }
"$SDB" shell "0 was_execute BingeItApp.BingeIt" >/dev/null
for i in $(seq 1 30); do
  if body="$(curl -sf -m 2 "http://$TV:8642/api/health")"; then echo "engine: $body"; exit 0; fi
  sleep 1
done
echo "engine did not answer"; exit 1
