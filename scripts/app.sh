# Sourced by the TV scripts: which app they work on, and which TV.
#   APP=tv      the TV app (the default): screens as web pages
#   APP=tv-gl   the TV-GL app, installed beside it under its own name: screens drawn with WebGL
# The TV's address comes from TV, in the environment or in .env.local (see .env.example).
[ -f .env.local ] && { set -a; . ./.env.local; set +a; }
APP="${APP:-tv}"
app_field() { python3 -c 'import json,sys; print(json.load(open("src/shared/apps.json"))[sys.argv[1]][sys.argv[2]])' "$APP" "$1"; }
PACKAGE="$(app_field package)"
PORT="$(app_field servicePort)"
# Nothing set yet: ask once, and keep the answers in .env.local (never committed).
if [ -z "${TV:-}" ]; then
  if [ -t 0 ]; then
    echo "First run: where is your TV? (kept in .env.local, which is never committed)"
    read -r -p "  TV's IP address (TV: Settings > General > Network > Network Status > IP Settings): " TV
    read -r -p "  Tizen Studio certificate profile [bingeit]: " PROFILE
    PROFILE="${PROFILE:-bingeit}"
    [ -n "$TV" ] || { echo "no address given"; exit 1; }
    printf 'TV=%s\nPROFILE=%s\n' "$TV" "$PROFILE" > .env.local
    echo "saved to .env.local"
  else
    echo "Set TV to the address of your TV, in the environment or in .env.local (see .env.example)"; exit 1
  fi
fi
