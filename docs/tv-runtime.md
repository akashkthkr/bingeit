# TV service runtime: what the probe found

Measured on a Samsung QN85QN90B (2022, Tizen 6.5, armv7) with `spike/probe`,
a web app whose background service reports its own capabilities over HTTP.

| Capability | Result |
|---|---|
| Service runtime | Node.js 12.16.3 (V8 8.5), `async`/`await` and `BigInt` available |
| Core modules | `net`, `dgram`, `fs`, `crypto`, `dns`, `stream`, `zlib`, `worker_threads` all load |
| Outbound TCP | Works (connected to a public host on 443) |
| UDP | Works (socket bound on an ephemeral port) |
| HTTP server | Works, reachable from the UI and from other machines on the LAN |
| Writable storage | `/tmp` and `/opt/usr/home/owner/share/tmp`; the app folder and `/` are read-only |
| Memory | 1.87 GB total, about 90 MB reported free at probe time; `process.memoryUsage()` is denied |
| Signing | A plain Tizen developer certificate installs fine in Developer Mode |

## Consequences

- The service bundle must target Node 12: no native addons, no optional
  chaining in shipped code unless compiled down.
- Low free memory means the torrent engine must stream through a bounded
  buffer on disk in `/tmp`, not hold pieces in memory.
- `tizen install` fails without a message if the `.wgt` file name contains a
  space; keep the widget `<name>` free of spaces.

## Not yet proven

- A torrent actually downloading and playing through the TV's player.
- How much `/tmp` space is available and whether it survives app restarts.
