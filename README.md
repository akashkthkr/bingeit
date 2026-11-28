# BingeIt

A streaming app for Samsung Tizen TVs: browse films and series and play them
on the TV itself. No server, no login, driven entirely by the TV remote.

## Status

Early development: the app installs on the TV, the screens start the
background engine and talk to it over loopback. What the TV can and cannot
do is recorded in `docs/tv-runtime.md`; experiments live in `spike/`.

What is built, next and deferred: `docs/ROADMAP.md`. How we work:
`docs/PROCESS.md`.

## Layout

- `src/service/`: the engine, the app's Tizen background service. Bundled
  by esbuild into one CommonJS file for the TV's Node 12.16.
- `src/ui/`: the screens, a SolidJS app built by Vite for Chromium 85.
- `src/shared/`: what both halves agree on (port, IDs, message shapes).
- `tizen/`: the widget's `config.xml` and icon.

## Development

```sh
npm install
npm test          # unit tests with coverage (100% required)
npm run typecheck
npm run check:node12   # build, then run the service bundle on Node 12.16.3
npm run deploy         # development build onto the TV (Developer Mode)
GL=1 npm run deploy    # the WebGL app, installed as "BingeIt WebGL" beside the current one
```

`deploy` needs Tizen Studio and the `bingeit` signing profile.

Code is written test-first. Logic lives in `src/` with a colocated
`*.test.ts` for every module.
