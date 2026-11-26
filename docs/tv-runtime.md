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

## Torrent spike result

`spike/torrent` bundles a JavaScript torrent client into the service and
plays the Creative Commons film Sintel through a plain `<video>` element.

- The service joined the swarm from the TV (42 peers) with no helper machine.
- 129 MB arrived in under 20 seconds, peaking around 200 Mbps.
- The TV's player started and kept playing from the service's local HTTP
  stream (`http://127.0.0.1:<port>/<file>`).

So "no server" is achievable on this model.

## Not yet proven

- Seeking into parts of a large file that have not downloaded yet.
- Memory behaviour on a multi-gigabyte 4K file.
- How much `/tmp` space is available and whether it survives app restarts.

## Compiled engines are not allowed

The service cannot start any other program: `child_process` fails with
`EACCES` for `/bin/sh` and for a script written to `/tmp`. A native torrent
engine (Rust, Go, C++) therefore cannot run on a retail TV.

What remains open for a faster core is WebAssembly: Node 12 can load WASM
inside the service, so hot paths such as piece hashing could be written in
Rust and compiled to WASM while JavaScript keeps owning the sockets.
