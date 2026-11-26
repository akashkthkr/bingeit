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
| CPU | Samsung "Pontus": 4x Cortex-A72 @ 1.7 GHz, 32-bit (armv7l) userland, no CPU quota, all 4 cores usable (4 jobs ran 3.68x faster than 1) |
| CPU crypto features | `neon aes pmull sha1 sha2 crc32`, but neither the service's OpenSSL nor the web engine's WebCrypto uses the SHA-1 instructions |
| Memory | 1.78 GB total; MemAvailable ~390 MB, MemFree ~34 MB; `process.memoryUsage()` is denied |
| libuv pool | 4 threads, fixed before our code runs (`UV_THREADPOOL_SIZE` set in `service.js` has no effect) |
| Threads | `worker_threads` work (115 ms to start one); `SharedArrayBuffer` and `Atomics` available |
| UI engine | Chromium 85 (`file:` origin, secure context, WebCrypto available, 4 hardware threads) |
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

## Where the 157 MiB/s came from

The scout in `spike/sha1-race` measured single-core SHA-1 on the TV properly:

| Workload (one core, `crypto.createHash`) | MiB/s |
|---|---:|
| 16 KiB pieces | 157-181 |
| 256 KiB pieces | 226 |
| 1 MiB pieces | 228 |
| 4 MiB pieces | 232 |
| One 32 MiB update (raw ceiling) | 224 |

So one Cortex-A72 core does about 230 MiB/s (~7 cycles/byte, a software
path). The 157 figure is per-call overhead at tiny 16 KiB pieces. Real
torrent pieces are 256 KiB or larger.

The web engine's WebCrypto is similar per core (240-282 MiB/s), but moving
bytes from the service to the UI over loopback runs at only 82 MiB/s, so the
UI process is not a useful place to verify pieces the service downloaded.

## Compiled native code is not allowed (two independent walls)

Both ways to run compiled code were tried on the real TV and both are blocked
by the platform, not by tooling:

1. **External program.** `child_process` fails with `EACCES` for `/bin/sh`
   and for a script written to `/tmp`. So a standalone Rust/Go/C++ binary
   cannot be spawned.
2. **Native Node addon.** A real `armv7` N-API addon was cross-compiled and
   shipped in the app. Loading it from the app dir, `/tmp`, and the writable
   share dir all fail with `failed to map segment from shared object` — the
   signature of a `noexec` mount refusing an executable memory mapping. So a
   `.node` addon cannot be loaded either.

Getting past this needs root (firmware modification), which is out of scope
and risks the TV. On a retail set, the service runs interpreted code only.

## WebAssembly works, but buys almost nothing here

`WebAssembly` is available in the service and ran a compiled module correctly.
It is the one way to run compiled logic. But the torrent hot path does not
need it, because the one CPU-heavy operation — SHA-1 over every piece — is
already served by Node's built-in `crypto` (OpenSSL C++), which ships with the
runtime and is not subject to `noexec`.

All three were raced **on the TV's own CPU** (`spike/probe` benchmark build),
hashing 64 MiB in 16 KiB blocks. A real Rust SHA-1 was compiled to wasm32
(1.9 KB, verified bit-for-bit against `crypto` on seven sizes) and loaded in
the service:

| Implementation                        | Throughput | vs built-in |
|---------------------------------------|-----------:|------------:|
| Node `crypto` (built-in C++/OpenSSL)  | 157 MiB/s |     — |
| Rust -> WebAssembly                   |  36 MiB/s | 4.4x slower |
| Pure JavaScript                       |  27 MiB/s | 5.8x slower |

WASM is *4.4x slower than the built-in C++* on this hardware: the TV's V8 8.5
(2020) has a weak WASM JIT, while OpenSSL's ARM SHA-1 is hand-tuned assembly.

**Conclusion:** the engine uses `crypto` for hashing (the fastest option on
the TV, by far) and keeps sockets, peer protocol and piece selection in
JavaScript (I/O-bound). Rust/WASM is not used anywhere -- it would be slower.
