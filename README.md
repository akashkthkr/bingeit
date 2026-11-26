# BingeIt

A streaming app for Samsung Tizen TVs: browse films and series and play them
on the TV itself. No server, no login, driven entirely by the TV remote.

## Status

Early development. The torrent engine running on the TV is not yet proven;
see `docs/` once the spike lands.

## Development

```sh
npm install
npm test          # unit tests with coverage (100% required)
npm run typecheck
```

Code is written test-first. Logic lives in `src/` with a colocated
`*.test.ts` for every module.
