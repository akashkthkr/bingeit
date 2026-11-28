#!/usr/bin/env bash
# Presses keys on the TV from the laptop, for a development build:
#   scripts/remote.sh down down ok      (also: up left right back play pause ff rew stop)
#   scripts/remote.sh mute              mutes the TV (see /api/log for the result)
#   APP=webgl scripts/remote.sh ...     the WebGL app instead of the current one (scripts/app.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/app.sh
TV="${TV:-192.168.0.10}"
codes=()
for key in "$@"; do
  case "$key" in
    up) codes+=(38) ;; down) codes+=(40) ;; left) codes+=(37) ;; right) codes+=(39) ;;
    ok) codes+=(13) ;; back) codes+=(10009) ;; play) codes+=(415) ;; pause) codes+=(19) ;;
    ff) codes+=(417) ;; rew) codes+=(412) ;; stop) codes+=(413) ;;
    mute) codes+=(900001) ;; # not a key: DEV_MUTE in src/ui/remote/dev-remote.ts
    *) echo "unknown key: $key"; exit 1 ;;
  esac
done
IFS=,; curl -s -m 3 -X POST "http://$TV:$PORT/api/remote" -d "${codes[*]}"; echo
