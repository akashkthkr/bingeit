# Loading: what loads when, without ever costing a frame

Design note, 2026-11-27. Product owner: "Butter smooth is not a north star, it's a P0 from day 0",
and "reduce the perceived lag". Status: the widening's part is built (the focused title's images on a pause; at
each rest the small backdrop of every title in reach, then the titles one key away in full; the tile opening
on its picture); the scheduler, reading order and the persistent player are not.

## The two goals, and how we measure them

1. **Smooth (P0).** On the TV, while anything moves, frames take 16.7 ms (60 fps): median 17 ms,
   95th percentile under 20 ms, on every screen and every key. Measured by the frame probe on the TV.
2. **No perceived lag.** What the viewer asks for appears whole the moment the motion lands:
   - a tile widens 300 ms after focus rests, every time, with its backdrop already drawn
     (target: the full backdrop ready for 95% of widenings);
   - posters are there before a row slides them into view;
   - a preview starts within 1 s of the rest.

   Measured by the probe too: rest-to-widened time, the share of widenings with the full backdrop
   ready, and frame times while loading in the background.

## What we know (measured)

| Fact | Consequence |
|---|---|
| The TV's main thread is ~50x slower than a laptop's. | Any work during motion shows. Background work must stop while the viewer is moving. |
| A YouTube player loads on the screens' own thread (no separate process on the TV): 0.5-1 s of blocking per new player. | A new iframe per preview means stutter after every rest. |
| The TV decodes and draws an image the first time it shows. | Showing an image that isn't decoded costs a frame. Decode ahead, off the main thread. |
| Posters: 300x450, 31 KB. Backdrops: small 480x270 at 24 KB; medium and large are the same 1920x1080 file, 976 KB and ~8 MB once decoded. Logos: 800x310 PNG, 328 KB. | Backdrops are the heavy item: prefetch them with a budget, and use the small one as an instant stand-in. |
| Home creates every tile of every row at once. | ~200 images requested and decoded together at launch, in no useful order. |

## Principles

1. **Motion never waits for the network.** Widening, sliding and opening screens always run on time.
   What they show is progressive: whatever is ready, then better, crossfaded.
   - *Rejected: "widen only once the backdrop is ready"* (the uncommitted preloader as written). It
     looks clean but makes timing depend on the network. A tile that sometimes widens late feels
     laggy, which is worse than one that is sharp a moment later.
2. **Predict and prepare.** Everything the next likely move needs is downloaded and decoded before
   the move, so the progressive fallback is rarely seen.
3. **Background work never competes with a moving frame.**
   - It pauses while keys are pressed (within 300 ms of the last one) and resumes at rest.
   - A few downloads at a time; one decode at a time.
   - Decoding happens off the main thread (`img.decode()`, or `createImageBitmap` on a blob).
4. **What's visible loads in reading order** (top to bottom, then left to right); **what's next
   loads by distance from the focus.**
5. **Memory has a budget.** Decoded backdrops are kept in a small most-recently-wanted set; far
   ones are released (no reference left, so the engine can drop the decoded copy).

## The scheduler: one queue, five priorities

All screens hand URLs to one image scheduler. It downloads and decodes by priority and re-sorts
whenever focus moves. Work at P2 and below runs only while the viewer is at rest.

| Priority | What | Example on Home |
|---|---|---|
| P0 now | What the focused item shows | The focused tile's poster, its small and full backdrop and logo; the hero's backdrop and logo |
| P1 visible | Everything on screen, in reading order | The posters of the visible rows, top row first, left to right |
| P2 next move | What one key from here shows | Left and right neighbours' backdrops and logos; the landing tile in the row above and below (each row remembers its column) |
| P3 soon | Just off screen | The next ~5 posters to the right in each visible row; the next row's posters before it slides in; every visible tile's small backdrop |
| P4 idle | The rest of the screen | Other rows' posters, further out, only when nothing else is waiting |

- **Rows below:** when focus enters a row, the row beneath moves up to P2/P3, so Down lands on a
  ready row.
- **Budgets on the TV:**
  - 4 downloads at once, 1 decode at a time;
  - about 6 full backdrops decoded at once (~50 MB): the focused one, its neighbours, and the
    landing tiles above and below;
  - posters and small backdrops are cheap (~0.5 MB decoded each) and kept for the screen's life.
- **Virtualisation:** each row mounts only the tiles in view plus a margin (about 3 each side). The
  scheduler works on URLs, not on mounted tiles, so preparing ahead doesn't need the DOM.
  - **Built for the WebGL rows (2026-11-28, `src/tv/home/making.ts`; checked in tests, not yet on the TV):**
    made all at once, Home's rows held the worker ~2 s at launch and no poster was asked for until the end
    of it. Now the first screen is made with the rows: the rows on it and those one key away, the next row
    below (the renderer's margin), each with the tiles on screen and four beyond. The rest follows once that
    screen is drawn, a slice every 80 ms (a row with its first screen of tiles, or a row's next screen of
    tiles), nearest the focus first, and only once the remote has been still 700 ms (a rest and its motion).
    A key that moves focus makes what the next key could bring on screen (at most a row, or one tile). A
    row's tiles are made from its first, in order, and nothing made is unmade: once all is made, Home is
    what it was.
  - **The first frame only what it shows (since 2026-11-28; checked in tests, not yet on the TV):** building
    Home was still one task of 260-440 ms on the TV, most of it making nodes. Until the first frame with
    titles is drawn, only the rows on screen are made, each with its tiles on screen, and the widened views
    of the focused row alone (the others' are shut, and show nothing): 93 nodes instead of 209 (94 instead
    of 179 with Continue watching). The frame after it brings the other rows' views; the frame after that,
    what the first pass made before (the rows one key away, the next row below, four tiles beyond the
    screen); then the slices as above. "Drawn" is the renderer's word (`src/tv/frames.ts`): a frame asked
    for of the worker runs before the renderer's own once a screen has been made in one long task. Home
    asks for the lists of its first screen's rows and the next row's alone (at the worker's start:
    `home/warm.ts`) and for the others once that screen is drawn: asked for with them, they came in and
    were parsed (1.6 MB of JSON) on the same thread while Home was being made. Should those first lists
    come back empty, the rows under them move up into the first screen and theirs are asked for at once.
    The rows whose lists came before Home was made are given their titles outright, from the top down to
    the first still loading: a list that is in still answers a turn after it is asked for, and each of those
    rows was first made with empty tiles, thrown away within the same task. In all, the nodes made for the
    first frame (in tests, those thrown away included): 355 before, 137 now.

## Widening, step by step

1. **On focus (a key):** the tile's P0 work starts at once: the small backdrop (24 KB, usually
   already decoded at P3) and the full one.
2. **On the key (since 2026-11-27; it was at rest, 300 ms):** the tile widens at once, revealed on the GPU (no
   relayout); the tile focus left closes in step with it. The top section still follows at rest.
   - The backdrop layer shows the full image if decoded; otherwise the small one, upscaled and
     slightly soft, crossfaded to the full one when it is ready (typically within 100-300 ms).
   - It never shows an empty area.
   - **The tile opens on its picture.** A picture that is ready is whole and opaque from the first
     frame, uncovered from the poster's edge as the tiles after it move aside (a window sliding out
     while its content slides back: two transforms, on the compositor). The poster, drawn again on
     top, dissolves into it. Only a picture that arrives after the tile has opened fades in.
   - *Rejected: fading the backdrop in as the tile widens* (the mock, and the first build). With the
     picture ready it still showed an empty widened tile first, which reads as loading.
   - *Rejected: one image for both, the backdrop cropped into the tile.* No lighter (the poster is
     27 KB, the small backdrop 26 KB), and the tile loses the title drawn on its poster.
3. **Same rest:** P2 starts preparing the neighbours, so the next move lands on a ready tile.

**Pros:** constant timing; whole at once in the usual case; at worst briefly soft, never empty.
**Cons:** the full backdrop sometimes arrives a moment late (soft for ~0.2 s); about 1 MB of
download per neighbour readied.

## Trailers

| Option | Pros | Cons |
|---|---|---|
| A new YouTube iframe per preview (today) | Simple | 0.5-1 s of main-thread blocking per preview: stutter after every rest |
| **One persistent player, reused** | The heavy load happens once (at launch, while the hero is being read); each preview then switches video (`loadVideoById`), far cheaper. Moved to the widened tile by transform. | One player's memory always held; previews still play YouTube's own code |
| Prefetching neighbours' videos | Instant start | Needs hidden playback (against YouTube's terms); bandwidth and the video decoder; no |
| Our own `<video>` from the trailer file | Lightest, no YouTube code | Against YouTube's terms: needs the product owner's yes |

**Built for the WebGL app (2026-11-27, seen on a laptop):** one kept player. The engine's trailer page takes
`mode=kept`: it loads YouTube's player once, at launch behind the launch screen, and each preview only
changes its video (`load`); its reports carry the video's id. The page shows it over the widened tile the
worker draws (`src/ui/gl/PreviewLayer.tsx`), and draws the tile's foot shade, logo and time left again over
the video. What a change of video costs on the TV is not yet measured.

**Recommendation:** one persistent player.
- **Readying the next preview:** at rest, `cueVideoById` for the focused tile, which fetches its
  details but not its video.
- **Start:** play at the 500 ms rest.
- **Leaving:** pause when focus moves on (built), and the player stays for the next preview.
- **The title page:** reuses the same player for its backdrop trailer.

## Other screens, same rules

- **Title page:**
  - P0: backdrop and logo.
  - P1: episode stills in reading order.
  - P2: the next season's stills, and cast faces when Down is one key away.
- **Search:** results load in reading order. Each new query re-sorts the queue, and
  older results drop to P4.
- **Player:** nothing loads behind it. The scheduler pauses while video plays, and the trailers
  are already gone (built).

## The renderer

The scheduler sits above whichever renderer wins the spike (DOM today, LightningJS/WebGL to be
measured). Lightning already decodes textures off the main thread and loads only nodes within its
bounds; the priorities above still decide the order.

## What we would open source

- **The TV frame probe:** moving vs settling frames, exact key handling, and long tasks by where
  they ran.
- **The priority image scheduler:** interaction-aware, with a decode budget and memory set.
- **The GPU-only widening:** a clipped reveal, the still ring, and the ring that grows on the GPU.
- **The persistent YouTube preview player.**

## Risks

- **TV memory under the decoded-image budget:** measure on the TV; shrink the set if needed.
- **Decoded copies dropped early:** the engine may drop decoded images we released, and re-decode
  them later. Keep references to the decoded set; measure.
- **YouTube's terms on a persistent player:** it is a normal visible embed, so this is fine. Cueing
  is allowed; hidden playback is not, and we don't do it.
