#!/usr/bin/env bash
# Makes a release: checks the code, then builds and packages every app into dist/release, named by version.
# Needs Tizen Studio and a certificate profile (PROFILE, "bingeit" unless set). See docs/RELEASING.md.
set -euo pipefail
cd "$(dirname "$0")/.."
TIZEN="${TIZEN:-$HOME/tizen-studio/tools/ide/bin/tizen}"
PROFILE="${PROFILE:-bingeit}"
VERSION="$(node -p "require('./package.json').version")"

npm run typecheck
npm test
npm run check:node12

rm -rf dist/release && mkdir -p dist/release
for APP in tv tv-gl; do
  node scripts/build.mjs --app "$APP"
  (cd dist/app && "$TIZEN" package -t wgt -s "$PROFILE" -- . >/dev/null && mv -- *.wgt "../release/bingeit-$APP-$VERSION.wgt")
done
(cd dist/release && shasum -a 256 -- *.wgt | tee SHA256SUMS)
echo "release $VERSION: dist/release"
