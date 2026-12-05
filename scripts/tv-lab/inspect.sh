#!/usr/bin/env bash
# Relaunches the WebGL app on the TV with its web inspector, forwards it to 127.0.0.1:9300 and mutes the TV.
SDB="${SDB:-$HOME/tizen-studio/tools/sdb}"; TV="${TV:?set TV to the address of your TV}"
for i in 1 2 3 4 5; do "$SDB" connect $TV >/dev/null 2>&1; "$SDB" devices | grep -q "^$TV" && break; sleep 1; done
"$SDB" shell "0 kill BingeItWGL" >/dev/null 2>&1; sleep 2
OUT=$(mktemp); ("$SDB" shell "0 debug BingeItWGL.BingeIt" > "$OUT" 2>&1 &)
for i in $(seq 1 30); do grep -q "port" "$OUT" && break; sleep 1; done
PORT=$(grep -o "port: [0-9]*" "$OUT" | grep -o "[0-9]*"); echo "inspector port $PORT"; echo $PORT > /tmp/lastport
for i in $(seq 1 25); do curl -sf -m 1 http://$TV:8643/api/health >/dev/null && break; sleep 1; done
sleep 2; for i in 1 2 3 4 5; do "$SDB" connect $TV >/dev/null 2>&1; "$SDB" devices | grep -q "^$TV" && break; sleep 1; done; "$SDB" forward tcp:9300 tcp:$PORT
sleep 4; cd "$(dirname "$0")/../.." && APP=tv-gl scripts/remote.sh mute >/dev/null; sleep 1.5
curl -s -m 4 http://$TV:8643/api/log | python3 -c "import json,sys; print([e['message'] for e in json.load(sys.stdin) if 'dev:' in e['message']][-1:])"
curl -s -m 3 http://127.0.0.1:9300/json | python3 -c "import json,sys; print([t['type'] for t in json.load(sys.stdin)])"
