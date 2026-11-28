# Sourced by the TV scripts: which installed app they work on (src/shared/identity.ts).
#   APP=main    the current app (the default)
#   APP=webgl   the WebGL app, installed beside it under its own name; GL=1 means this unless APP says otherwise
APP="${APP:-${GL:+webgl}}"
APP="${APP:-main}"
app_field() { python3 -c 'import json,sys; print(json.load(open("src/shared/apps.json"))[sys.argv[1]][sys.argv[2]])' "$APP" "$1"; }
PACKAGE="$(app_field package)"
PORT="$(app_field servicePort)"
