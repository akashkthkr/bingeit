# Sourced by the TV scripts: which app they work on, and which TV.
#   APP=tv      the TV app (the default): screens as web pages
#   APP=tv-gl   the TV-GL app, installed beside it under its own name: screens drawn with WebGL
# The TV's address comes from TV, in the environment or in .env.local (see .env.example).
[ -f .env.local ] && { set -a; . ./.env.local; set +a; }
APP="${APP:-tv}"
app_field() { python3 -c 'import json,sys; print(json.load(open("src/shared/apps.json"))[sys.argv[1]][sys.argv[2]])' "$APP" "$1"; }
PACKAGE="$(app_field package)"
PORT="$(app_field servicePort)"
: "${TV:?Set TV to the address of your TV, e.g. TV=192.168.0.10, in the environment or in .env.local (see .env.example)}"
