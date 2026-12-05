# TV service runtime: what the probe found

Measured on a Samsung QN85QN90B (2022, Tizen 6.5, armv7) with `spike/probe`
(the `spike/` experiments named in this document are not part of this repository; their results are),
a web app whose background service reports its own capabilities over HTTP.

| Capability | Result |
|---|---|
| Service runtime | Node.js 12.16.3 (V8 8.5), `async`/`await` and `BigInt` available |
| Core modules | `net`, `dgram`, `fs`, `crypto`, `dns`, `stream`, `zlib`, `worker_threads` all load |
| Outbound TCP | Works (connected to a public host on 443) |
| UDP | Works (socket bound on an ephemeral port) |
| HTTP server | Works, reachable from the UI and from other machines on the LAN |
| Writable storage | `/tmp` and `/opt/usr/home/owner/share/tmp`; the app folder and `/` are read-only |
| CPU | Samsung "Pontus": 4x Cortex-A72 @ 1.7 GHz, 32-bit (armv7l) userland, no CPU quota, all 4 cores usable (4 jobs ran 3.4-3.7x faster than 1, depending on the TV's own load) |
| CPU crypto features | `neon aes pmull sha1 sha2 crc32`. The service's OpenSSL does not use the SHA-1 instructions (~7 cycles/byte); the web engine's WebCrypto hashes at their speed (2.34 cycles/byte) |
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
- Whether the app's data folder survives a TV reboot (it survives app
  restarts and reinstalls).

## Storage (`spike/storage`)

| Folder | Writable | Backed by | Write speed |
|---|---|---|---|
| `/tmp` | yes | **RAM** (64 MiB written cost 69 MB of MemAvailable) | - |
| `/opt/usr/home/owner/apps_rw/<package>/data` (app's own) | yes | flash | ~10 MiB/s |
| `/opt/usr/home/owner/share/tmp`, `share`, `content` | yes | flash | 9-25 MiB/s |
| `/opt/usr/media`, `/home/owner` | no (EACCES) | | |

- A 1 GiB file was written, read back at 151 MiB/s and deleted in
  `share/tmp` (capped there on purpose; the real limit was not hit).
- Files in every writable folder survived an app restart and reinstall.
- **Consequences:** never put piece data in `/tmp` (it costs RAM, and the TV
  kills the service when memory runs low). Cache in the app's own data
  folder, which Tizen deletes on uninstall, as a rolling window of up to
  ~1 GiB with auto-clean. Flash writes at only ~9-25 MiB/s, about the
  download peak (~24 MiB/s), so the engine should play from a small RAM
  buffer and write to flash behind it, and not write pieces it will never
  need again.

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

The web engine's WebCrypto is a different story (corrected after the
pipelined probe below). Its crypto thread hashes at 1.44 ms per MiB, 2.34
cycles/byte at 1.7 GHz: the speed of the CPU's SHA-1 instructions, about
700 MiB/s on one thread. The 240-282 MiB/s measured first was the UI's main
thread copying each piece into `digest()`, not the hashing. Even with 32
digests in flight it stops at ~410-500 MiB/s, and the service can move bytes
to the UI over loopback at only 60-82 MiB/s, so the UI is still not a useful
place to verify pieces the service downloaded.

## Using all four cores: 157 -> ~800 MiB/s

The race in `spike/sha1-race` put every idea we could find under the same
harness on the TV: 32 MiB of random data in a `SharedArrayBuffer`, the
expected SHA-1 of every piece, time measured from the call until every
verdict is known, and a flipped byte that must be rejected exactly. Each
row below is the median of 5 interleaved rounds, and each speed-up is paired
with the single-core baseline of the same round.

| Verifier (on the TV) | 16 KiB | 256 KiB | 1 MiB | 4 MiB |
|---|---:|---:|---:|---:|
| `createHash` on the main thread (baseline) | 164 | 227 | 229 | 230 |
| 3 worker threads, `createHash` | 393 (2.5x) | 637 (2.8x) | 634 (2.8x) | 564 (2.4x) |
| 4 worker threads, `createHash` | 577 (3.6x) | 785 (3.5x) | 740 (3.2x) | 806 (3.5x) |
| 4 worker threads, 4-lane wasm SIMD kernel | 768 (4.7x) | 879 (3.9x) | 885 (3.9x) | 849 (3.6x)\* |

MiB/s, verifying all 32 MiB in one call. \*At 4 MiB the SIMD candidate does
not use its kernel (too few pieces to fill 4 lanes per worker): that cell is
`createHash` in 4 workers. On this TV single results move by up to ~35% and
5-round medians by up to ~25%: the set runs its own processes (load average
11-15), and identical code differed by 22% over 5 rounds. Differences under
~25% mean nothing.

- **Doubling 157 is easy; the lever is the other three cores.** Every
  4-thread verifier does 3.2-4.7x the baseline at every piece size when it
  checks a whole batch at once, as when resuming a download. Each thread runs
  the same OpenSSL at the same ~230 MiB/s.
- **While streaming, speed is not the limit.** The engine checks each piece
  as it completes, one at a time. Measured that way on the TV, the 4-thread
  pool reaches 1.8-2.5x the baseline in bursts at 256 KiB-1 MiB and gains
  nothing at 16 KiB (the hand-off costs as much as hashing a small piece).
  But downloads peaked at ~24 MiB/s, a tenth of what one core verifies. The
  pool's real benefit is that the main thread, which feeds the video, stays
  80-100% free at 256 KiB and up, against fully busy while it hashes.
  Hashing one piece on the main thread blocks it for 0.1 ms (16 KiB) to
  17 ms (4 MiB); the 219-245 ms seen in the batch race was the whole 32 MiB
  call, not a per-piece cost.
- **The SIMD kernel is the first thing faster than the platform's crypto.**
  A hand-assembled WebAssembly SIMD kernel hashes 4 pieces at once and does
  264-279 MiB/s per core against OpenSSL's 200-212 with all cores busy. It
  clearly wins only at 16 KiB (+33%); from 256 KiB up the gain is within
  the noise, and at 4 MiB it does not run at all. It also needs V8 8.5's `--experimental-wasm-simd` flag and 1.5 s
  of setup.
- **The ceiling is ~0.9-1.1 GiB/s.** Four cores at OpenSSL's 232 MiB/s is
  ~930; at the SIMD kernel's rate ~1,080, minus copies and the TV's own load.
  The laptop's 1.7 GiB/s on one core comes from the CPU's SHA-1
  instructions. This CPU has them too, but only the web engine uses them,
  WebAssembly has no SHA instructions, and native code is blocked (below).
- **What lost:** `pbkdf2` on the libuv pool (the pool math is exact, but the
  main thread still copies every piece: at most 393 MiB/s); scalar
  WebAssembly (108-123 MiB/s per core, half of OpenSSL); an 8-lane SIMD
  kernel (its second group of lanes spills registers: ~181 MiB/s per core);
  and the UI's WebCrypto (bounded by the loopback transfer).

**Engine decision:** verify pieces in a pool of `createHash` worker threads
created once when the service starts, 3 threads while a video plays and 4
otherwise. It re-checks a download at 2.4-3.5x the baseline at real torrent
piece sizes (256 KiB and up), keeps the main thread free while streaming,
and is proven tech with no flags. The SIMD kernel stays in the spike: its
measurable gain is at 16 KiB pieces, which real torrents do not use.

**The service can be killed without warning.** In 4 of 11 TV runs the
service process vanished at a random point (connection refused). Every
candidate involved ran to the end on a re-run, including the exact race that
died once. The TV denies access to its logs (`dlog`, `sdb pull` of `/tmp`),
so the race service now keeps a once-a-second flight record in `/tmp` and
reports the previous run's record on start. The one death it caught:

- the platform never called `onStop` or `onExit`, so this was a hard kill or
  a crash, not a polite stop;
- the last beat (68.9 s uptime) was in the UI half, while the browser
  engine pulled 32 MiB and hashed it; the service itself was idle;
- the service was at 104 MB resident with 24 MB free on the TV.

That fits the platform's low-memory killer reclaiming the largest background
process when the foreground app needs memory. A crash is not ruled out. For
the engine the consequence is the same: keep the service's footprint small
(no large in-memory buffers, at most 3-4 workers), save download progress as
it goes, and have the UI relaunch the service and resume if it stops
answering, for example while the player is using a lot of memory.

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

## WebAssembly works, and with SIMD it beats the built-in crypto per core

`WebAssembly` is available in the service and is the one way to run compiled
logic. The first race (`spike/probe`, 64 MiB in 16 KiB blocks, one core) put
a Rust SHA-1 compiled to wasm32 against the built-in `crypto`:

| Implementation                        | Throughput | vs built-in |
|---------------------------------------|-----------:|------------:|
| Node `crypto` (built-in C++/OpenSSL)  | 157 MiB/s |     — |
| Rust -> WebAssembly                   |  36 MiB/s | 4.4x slower |
| Pure JavaScript                       |  27 MiB/s | 5.8x slower |

**That WebAssembly figure was a measurement artefact.** The probe compiled
the module and timed it at once, so most of the run used V8's baseline tier,
which on 32-bit ARM makes a function call for every rotate; the optimizing
tier had not taken over yet. Warmed up properly in `spike/sha1-race`:

| Kernel (one core, all four busy) | MiB/s per core |
|---|---:|
| Node `crypto` (OpenSSL, ~7 cycles/byte) | 200-212 |
| Scalar WebAssembly (MVP) | 108-123 |
| 4-lane WebAssembly SIMD (behind `--experimental-wasm-simd`) | 264-279 |

The platform's OpenSSL runs SHA-1 at ~7 cycles/byte, a plain path: not the
SHA-1 instructions (~2 cycles/byte, as WebCrypto shows) and apparently not
NEON. Validated WebAssembly SIMD beats it by ~30% per core; scalar
WebAssembly still loses by half.

**Conclusion:** the engine hashes with `crypto` in worker threads (see
"Using all four cores" above) and keeps sockets, peer protocol and piece
selection in JavaScript (I/O-bound). WebAssembly SIMD is the known next step
if small-piece speed ever matters; it needs an experimental V8 flag, so it is
not used in the first version.
