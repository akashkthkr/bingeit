# How the screens are drawn: a worker, WebGL, and a thin page

Decision note, 2026-11-27. Status: **decided** (measured on the TV). Product owner: buttery smooth
is a P0 from day 0, with no compromise on the mock's UX; what doesn't exist, we build and open source.

## The problem, measured

On the TV (Tizen 6.5, Chromium 85) one main thread runs our code, lays out and paints the page, **and
runs YouTube's player**: there is no separate process for frames here. That thread is about 50 times
slower than a laptop's.

After every DOM optimisation we could make, Home still skimmed at a median of 37-71 ms a frame, and any
YouTube load froze it. Our own work per key is down to 8-10 ms. What is left is the browser's layout and
paint, and YouTube, on the same thread.

## What we measured (frame times on the TV, median / 95th percentile, ms)

| Same moves, same TV | Today: DOM | A: WebGL in a worker (hand-written) | B: Lightning + Solid in a worker |
|---|---|---|---|
| Skimming a row, 4 keys/s | 37-71 median | 17 / 17 | 17 / 17-33* |
| Skimming a row, 8 keys/s | not measured | 17 / 17 | 17 / 17 |
| One step, then the widening | 17-19 median | 17 / 17 | 17 / 17 |
| While a YouTube player loads on the main thread | stutters | 17 / 17 (main: 216-354) | 17 / 17 (main: 460, max 771) |

\* The first pass over posters never shown before: each new image is uploaded to the GPU on first
sight. The scheduler in `docs/loading.md` prepares them ahead, at rest.

Also confirmed on the TV:
- WebGL 1 in a worker, through OffscreenCanvas (`transferControlToOffscreen`);
- `requestAnimationFrame` in the worker;
- `createImageBitmap` with resizing, so images are decoded and scaled off the main thread
  (a median of 51 ms each in the worker);
- web fonts in the worker (Manrope drawn by the canvas text engine);
- cross-origin image loads from the worker: the app's access policy allows them. On a laptop, CORS
  blocks the posters.

## Decision

**The screens run in a worker and draw with WebGL, using Lightning's renderer (`@solidtv/renderer`)
through `@solidtv/solid`, behind our `WorkerPlatform`. The page's main thread is a thin host.**

- **Why not keep the DOM?** Layout and paint can't leave the main thread, and on this TV YouTube shares
  that thread. No amount of tuning gives 60 fps through a YouTube load.
- **Why Lightning and not our own renderer (A)?** Both hold 60 fps. Lightning brings a mature scene
  graph, rounded/border/shadow/gradient shaders, text, texture memory management, animations, focus
  management and a Solid binding, all made for set-top boxes (it runs Sky's and Xfinity's apps). We
  keep Solid and our logic.
- **What we build:** Lightning dropped its worker mode ("ThreadX") in v3. Our `WorkerPlatform` brings it
  back on the current renderer, and we will open source it. What the spike taught it:
  - the screen's canvas is passed in through the settings;
  - every other canvas the renderer asks for (text measuring, capability probes) is a fresh scratch
    `OffscreenCanvas`: handing out the screen's shrank it to 1x1;
  - the pixel ratio is given, since a worker has no `window`;
  - image decoding support is declared, so no probes run;
  - fonts reach the worker as blob URLs read by the page.

## Architecture

```
Page (main thread): the host, kept almost idle
  keys -> worker (every key, including media keys)
  Tizen APIs: start the engine, register keys, audio
  storage: localStorage, snapshotted at start, writes forwarded
  overlays positioned by the worker: YouTube (one persistent player), AVPlay video
  development: dev remote, mute, frame probe (frame times reported by the worker)

Worker: the app
  WorkerPlatform + Lightning WebGL renderer + @solidtv/solid
  every screen, focus, animation, image scheduling (docs/loading.md)
  catalogue, history, library, requests: the existing modules, unchanged
  talks to the engine (http://127.0.0.1:8642) directly

Engine (Node 12 service, its own process): unchanged
```

- **One message protocol between page and worker,** typed in `src/shared/`.
  - The page sends keys, storage, video events and overlay states.
  - The worker sends overlay placements (where the YouTube player or video sits),
    player commands, storage writes and probe lines.
- **Resolution independence:**
  - the app draws in design units on a 1920x1080 logical canvas, and the renderer scales it to
    the screen;
  - `tokens.ts` stays the single source of sizes, read by every screen;
  - checked at 1280x720, 1920x1080 and 3840x2160 as before.
- **Video:** the canvas is transparent where video plays, so AVPlay's plane shows through it, as
  the page does today.
- **YouTube:** one persistent player hosted by the page, placed over the widened tile, the title
  page's backdrop or the full trailer, at the rectangle the worker sends.

## Tests

- The same component tree renders as HTML under jsdom when `SOLIDTV_DOM_RENDERING` is set and
  `Config.domRendererEnabled` is on. Screens keep their testing-library tests.
- The protocol, the host and the `WorkerPlatform` have their own unit tests.
- 100% coverage stays a commit gate.
- Smoothness is gated on the TV with the frame probe: median about 17 ms, 95th percentile under
  20 ms while moving.

## Migration

The DOM app stays installed until the new one matches it on the main journeys. Then it is removed.
Each phase is test-first, measured on the TV, and committed in small steps.

1. **Foundation:**
   - the host and protocol, the worker app and `WorkerPlatform`;
   - tokens and fonts in the renderer;
   - the DOM-renderer test setup;
   - the frame probe fed by the worker;
   - the dev remote, mute, and the image scheduler.
2. **Home:**
   - shell: tabs and clock;
   - the hero (backdrop overlays, logo, meta line, description);
   - rows, Top 10 ranks, Continue watching;
   - the widening as a clipped reveal, the still ring;
   - the persistent preview player;
   - the loading priorities.
3. **Title:** the title page, its sections and the versions sheet, the person page, the full trailer.
4. **Search, filters and their side sheets, My List.**
5. **Starting and playing:**
   - the version race;
   - the player overlay over AVPlay;
   - the Audio & Subtitles strip, episodes, the next-episode card, buffering;
   - subtitles drawn by the renderer.
6. **Splash and logo,** toasts and problem screens. Then remove the DOM screens.

## What Home taught us (2026-11-27)

Measured on the TV with the frame probe, a GPU probe (each texture upload and each text drawn, with its
cost) and the worker's long tasks:

| Cost on the TV | Measured | What we do |
|---|---|---|
| Text drawn on a canvas, per text node | 4-18 ms (the first: 103 ms) | Text from SDF atlases: no per-text drawing at all |
| Uploading an image to the GPU | about 5 ms per MB (1920x1080: 38-48 ms) | Decode at the size shown; cut the hero's backdrop into four 750x422 pieces |
| `createImageBitmap` resizing | up to a second, on the calling thread | A separate image thread decodes, cuts and resizes; the bitmap is handed over |
| Making a new hero at each rest | 60-90 ms | The hero is made once and updated in place |

- **SDF text, generated by us** (`scripts/sdf`, `src/tools/sdf`): the browser's own font engine draws each
  glyph at its real weight and optical size, supersampled; an exact Euclidean distance transform turns it
  into a single-channel distance field; kerning is measured pair by pair as the browser applies it. Lightning's
  SDF engine draws it. Text the atlases lack (non-Latin) falls back to the canvas engine.
- **Fonts in the worker** are registered with their weight ranges (Lightning's faces thickened the regular
  weight of a variable font), with metrics read from the files (`scripts/font-metrics.mjs`).
- **Images** (`src/tv/images`): a hint in the URL's fragment (`size`, `fit`, `crop`) says how the screen shows
  it; Lightning's image texture is replaced by one that asks the image thread. While anything moves only
  poster-sized textures upload; bigger ones wait for a still frame. At rest the images one key away are
  decoded and uploaded ahead.

## Is the renderer the bottleneck? (measured 2026-11-27)

Lightning was chosen for what it brings, not because it was shown to be faster than our own drawing code
(they tied in the spike). So its own work inside each frame was timed on the TV (`src/tv/perf/stage-probe.ts`),
on the full Home screen, across 14 bursts of keys. Frames with something animating, of a 16.7 ms frame:

| Lightning's work per frame | Median | 95th percentile | Worst |
|---|---|---|---|
| All of it | 1-4 ms | 2-13 ms | 25 ms |
| Stepping the animations | | 0-2 ms | |
| Updating the tree (layout, transforms, bounds) | | 0-10 ms | |
| Filling and issuing the draw calls | | 0-5 ms | |

Beside it, in the same bursts:

- **Key handlers** (our logic, Solid, making nodes): 0 ms along a row; 10-16 ms at the median between rows,
  83 ms at worst.
- **Uploads on still frames:** up to 12-23 ms in one frame.
- **Draw calls:** 38-50 quads in 42-59 draw calls. Every image is its own texture, so nothing batches.

**Conclusion:** the usual frame spends 1-4 ms in Lightning. A renderer of our own could win back a millisecond
or two of that, which no viewer would see. The late frames come from work that lands in a moving frame
whatever draws it: a key between rows making nodes (10-83 ms), the tree update after many nodes change (up to
10 ms), and uploads at the rest. Lightning stays; that work moves out of the moving frames.

### What followed (on a laptop; to be measured on the TV)

- **One widened view per row** (`src/tv/home/Wide.tsx`). A tile is its ground, its poster and what sits on
  the poster. The backdrop, shade and logo of the widened tile are one view per row, made with the row and
  moved to the tile that rests. Tiles far off the screen are placed, not animated, when one widens.
- **Fading an image in when it is ready.** A node hears its image has loaded whether or not it is showing
  it, as soon as the image is set. So the view records which image it has ready and shows it only when it
  is both wanted and ready (`createReady`), rather than animating on the event.
- **A widened tile opens on its picture.** A backdrop that was ready when the tile opened is shown at once,
  not faded in: a loaded image is heard of within the turn it is asked for, so `createReady` tells an image
  that was there (`opens`, then `loaded` in the same turn) from one that came late, which fades in. The
  poster is drawn again over the picture and dissolves into it. The transition is set before the alpha it
  governs: the binding applies a node's properties in the order they are written.
- **A worker profile on a laptop.** A debugger attached to the drawing worker (Chrome's protocol,
  `Target.setAutoAttach`) gives a CPU profile per burst of keys: the same proportions as the TV at a
  fiftieth of the cost, without the TV. Development builds expose the stage as `self.bingeit` for it.

## The app in two halves (since 2026-11-27)

The page is no longer a thin host. It decides which screen is on top (its stack of screens) and still
draws what cannot or must not leave it: the film itself and the trailer's YouTube player, the launch screen
(up before the worker has started) and the message that the engine did not start (nothing else can be
counted on then). Under it lies the canvas, on which the worker draws the tabs under their top bar (Search
among them), each title's page, each person's titles, a title starting, the player's interface over the
film (see "The player", below), the full trailer's over its video, and the plain message that something
went wrong (see "Starting, the trailer and the messages").

- **Who has the remote:** the page, except while focus is in a screen the worker draws: then the page
  forwards every key (`startHost`). The worker tells the page when a title is chosen.
- **Who draws:** a `SurfaceScreen` stands where the page would draw the tabs or a title's page. It says which
  screen is on top and whether focus is in it; the canvas is hidden while one of the page's covers it.
- **The tabs and their top bar are the worker's** (`src/tv/shell`): one screen to the page, which no longer
  knows which tab is selected, nor whether focus is in the bar or in the tab. That is the shell's state
  (`src/ui/shell/shell-state.ts`), the same for the page's own `Shell` (the DOM build) and the worker. Only
  the launch screen stays the page's: it must be up before the worker has started.
- **One key does one thing.** Who hears a key is settled when it arrives (`src/tv/keys.ts`): a tab that gives
  focus to the bar (Up, Back) and the bar that then has it do not both act on that key.
- **Stacked screens.** A title's page, or a person's titles, is told apart by a key the page gives it. The
  worker makes it when it is first shown and keeps it, with where focus was, until the page drops it (Back).
  They stack: a title opened from another's More like this or from a person's titles, and back.
- **What a worker screen asks of the page:** to play something, a person's titles, the full trailer
  (answered when its Play button is pressed). The page still owns playing, the stack, and what is saved.
- **A worker screen's sheet and messages are the worker's** (`src/tv/sheet`, `src/tv/Toast.tsx`). A screen
  asks for a sheet of choices (a filter's, a title's versions) and waits for the answer, as before; the
  worker draws it over that screen and gives it the remote: the screen under it hears no key until it is
  answered or closed. A sheet stays with its screen: hidden while another is on top, gone when the page
  drops it. Messages show one at a time over whatever the worker draws. The top bar is drawn before the
  sheets: a sheet's dimming lies over the bar too.
- **A trailer under the canvas.** A title page's trailer plays in the one kept player, placed under the
  canvas over the whole screen. The page tells the worker while it plays, and the worker stops drawing its
  backdrop there: its text and shades stay over the video. (The canvas is transparent where nothing is
  drawn; the page's own ground is the document's, so nothing lies between.)
- **What is watched and kept** is written by the page's screens (and, by the worker's, My List, likes and
  recent searches, through its copy of storage). The page sends its storage along when a screen shows again
  and it has changed; the worker reads its lists anew.
- **One build configuration:** `node scripts/build.mjs --gl` enters through `src/ui/gl.html`; the worker's
  JSX is compiled for the renderer, the page's for the DOM.

## Pixel parity with the DOM screens

The DOM screens are the reference: the WebGL screens must match them pixel for pixel. `scripts/parity/`
holds the comparison (a Playwright function): both builds in the same state on a laptop, the pixels that
differ counted per region. Home at launch went from 1.03% of pixels differing to 0.13%; what is left is
the edges of letters, drawn by two different text engines (the browser's, and distance fields).

What it took, and holds for every screen to come:
- **Text sits in its line as CSS puts it.** The renderer's default centres text by eye, some two units
  higher than a page does; `textBaselineMode: 'linebox'` is CSS's rule (half the leading, then the ascent).
- **`line-height: normal` is whole units.** Chromium rounds the font's ascent and its descent each to a
  whole unit; a line is their sum (`normalLineHeight`, `ascent` in `src/tv/text.ts`). Unrounded, every line
  was a fraction short and what followed drifted. The same for the Top 10 ranks' canvas.
- **Baselines fall on pixel rows, by Chromium's own arithmetic** (`baselineRow`, read off the page line by
  line): lengths are kept in 64ths of a unit, cut off (37.7 is 37.6875); a line's baseline is its top, plus
  the whole units of half its leading (the fraction is dropped), plus the ascent; and it is drawn on the
  nearest row. Four lines at 37.7 so fall 38, 37 and 38 apart. The renderer spaces lines evenly: `twoLines`
  gives the line height and nudge for two lines, and `Paragraph` draws longer texts once per run of lines
  that share a nudge, each copy shown only over its own lines.
- **A block after such lines starts between rows.** Boxes are then drawn at the nearest row and text by the
  rule above, so a button's label can sit a row higher in its box than in the next title's. A screen with
  such a block lays its parts out from one running, fractional position (`src/tv/title/layout.ts`), not
  with the binding's flex.
- **A logo held to its box's height in a flex row is a hair short of it** (63.98 of 64: the width is
  worked out, cut to a 64th, and the height worked back). What is centred on it lands a row higher.
- **A box left to the binding is cut from its parent's as first placed**, and the renderer skips whatever
  box lies outside the screen: a column that slides up needs its width and height stated, or it vanishes.
- **All text is drawn last.** The renderer gathers a frame's text and draws it in one run after every
  rectangle and image, so nothing drawn later in the tree covers earlier text, unless it has a z-index:
  that draws the text met so far first (`OVER` in `src/tv/text.ts`; the sheet's scrim and panel, a
  message's box). Anything new that must cover text needs it.
- **A fade's `transition` comes before the `alpha` it governs** in the JSX: they are applied in that order.
- **A hidden node loads nothing.** A picture shown only once all its pieces are there is readied through
  `prepare`, which loads the textures themselves. Nor is a text laid out under a hidden parent: a box that
  waits for its words' size keeps the words beside it, hidden themselves, not inside it (`Toast.tsx`).
- **A row of boxes that may wrap is laid out here, not by the binding** (a sheet's options,
  `src/tv/sheet/layout.ts`): each box centred in the row, the row as tall as its tallest, the next row
  after it; a text tells how many lines it took once laid out.
- **`align-items: baseline`** is the difference of the two texts' ascents (a row's title and its note).
- **Tabular digits** (`font-variant-numeric: tabular-nums`, which badges inherit too): a face's tabular
  twin is the same atlas with the digits re-spaced to the font's `tnum` advance (`src/tv/fonts/tabular.ts`).
- **CSS letter spacing follows the last letter too**, inside its box (the badges).
- **What is made later is drawn later,** whatever its place among its siblings in the code: a node joins the
  end of its parent's list when it is made. What must stay under something made earlier (a tab first
  visited, under the top bar) goes in a container made once (`src/tv/App.tsx`, `src/tv/home/Rows.tsx`).
- **Words set among shapes are drawn on a canvas** (the logo, `src/tv/shell/drawn.ts`): the browser's own
  engine measures and draws them as the page does, and the shapes follow from those widths in one step.
  The layout is still Chromium's, to the 64th: an inline box that hangs under its line makes the line taller
  (the logo's reel: its name is 46.08 tall, not the 42 its line-height says); what is centred divides the
  space left by two and drops the odd 64th; an SVG's box is painted on whole pixels and its drawing
  stretched to them; a box's edges each go to the nearest pixel, so its size follows from where it starts.

## The player: the film is the page's, its interface the worker's

The video cannot leave the page: AVPlay's plane (a `<video>` element in a desktop browser) lies behind the
page and the canvas, and only the page can drive it. So the player is cut in two along the line the code
already had (`src/ui/player`):

- **The film** (`film.ts`, on the page in both builds): the video player, loading subtitles and finding the
  line for the moment playing, the engine's status, remembering how far it got, recovering a broken stream.
- **The interface** (`player-state.ts`, shared by both renderers as `title-state.ts` is): what shows over
  the film, where focus is, what each key does, the timers that hide the bars and settle a skip. It knows
  the film only as a `Film`: what it is doing now, and what can be asked of it.
- On the DOM screens the interface is given the film itself. In the WebGL build the page mounts a
  `PlayerHost` (`src/ui/gl`) in place of the DOM player, and the worker draws a stacked screen of kind
  `'player'` (`src/tv/player`) whose `Film` is a stand-in (`remote-film.ts`).

How the two halves talk (`src/shared/host-protocol.ts`):

- **Page to worker: `{ type: 'film', key, status }`**, where `status` is the fields of `FilmStatus` that
  changed (started, rolling, playing, buffering, ended, the error, the length, the audio tracks, the
  subtitles on offer and the one showing, the line showing now, the engine's swarm and downloaded parts,
  how many seeks are done), with where the film is. Changes within one turn go in one message. The worker's
  entry adds each message to what it heard before, so a screen made late still knows all of it.
- **Worker to page: `{ type: 'film', ask }`**: play, pause, seek, an audio track, a subtitle choice, a
  shift of the subtitles' timing, whether the bars show (`watch`), another episode, another version, close.
- **How often.** With the bars hidden and the film playing, the page sends nothing but a subtitle's line when
  it changes; the worker runs no timer and draws nothing, and the canvas is clear. While the bars show, the
  page sends where the film is at most four times a second, and the engine's status once a second (it is
  only asked for while something shows it, as before). When the bars come back, the worker first works the
  position out from the last one heard and the time since, and the page says where the film is at once.
- **What needs no message.** The worker looks up a series' episodes and the versions on offer with its own
  catalogue, tells the engine where a skip is heading straight from the worker, and offers the versions
  through `ask(sheet)` with `overVideo`. Play, pause and a subtitle choice show at once in the worker; the
  page's word follows.
- **What stands in the film's place is the worker's too** (`Opening` and `PlayerError` in
  `src/tv/player/Player.tsx`): the title's art until the picture moves (the very picture the Starting screen
  showed before it: the same texture, so nothing changes on screen as the player takes over) and the card
  saying why a film cannot be played. The worker knows `rolling` and `error` from the film's status. The
  page draws nothing for the player.
- **Keys.** The worker has the remote while the player is on top, also keys that are no action of the app's
  (`useAllKeys`): any key brings the bars back.

What the drawing took, beyond the rules above:

- **A soft shadow under words** (the Audio & Subtitles strip): the shadow alone is drawn once per line on a
  canvas (the words fall off the canvas, a canvas' width away) and laid under the same words drawn from the
  atlases. To be measured on the TV: some twenty lines are drawn when the strip first opens.
- **Characters the atlases lack that sit beside figures** (the minus before the time left, the dot before
  the time ready ahead) are texts of their own, so the figures beside them never go to the canvas engine.
- **A selector that reaches further than it reads:** `.next-card div` is also the keys' line inside the
  card, which so has the card's padding twice. Each block's place is worked out in `layout.ts`, with the
  numbers checked by hand in `layout.test.ts`.

## Starting, the trailer and the messages

The last screens the page drew are worker screens, stacked like a title's page (`StartingScreen`,
`TrailerScreen`, `ProblemScreen` in `src/shared/host-protocol.ts`).

- **While a title starts** (`src/tv/starting`, logic shared with the DOM screen in
  `src/ui/screens/starting-state.ts`). Whoever draws it asks the engine how the start goes: in the WebGL
  build that is the worker (`deps.engine.status`, twice a second), and nothing of it crosses to the page.
  The page starts the title (`play`, `race`) and hears one thing back: `{ type: 'started', id, release,
  fileIndex }`, or `back` when the viewer gives up.
- **Its backdrop is blurred once, small, on the image thread** (`src/tv/starting/backdrop.ts`,
  `src/tv/images/blur.ts`; the hint `blur=` in an image's address). The CSS's `blur(6px) brightness(0.4)`
  then `scale(1.05)`: the catalogue's 480x270 backdrop is blurred by 1.414 of its pixels through a 2D
  canvas' filter, uploaded once (it counts as a small upload), drawn stretched by 4 x 1.05 about the
  screen's middle and darkened by the node's tint (102/255). A title's page readies it with its own
  backdrop, so Play opens on it. Where the canvas has no filter the picture is only darkened.
- **The full trailer** (`src/tv/trailer`, logic shared with the DOM screen in
  `src/ui/title/trailer-state.ts`). The YouTube player stays an iframe on the page, and it is the one kept
  for previews: no second player is made (making one blocks the TV's page for about a second). While the
  trailer's screen is up, `PreviewLayer` lends the player to `TrailerHost` (`src/ui/gl`): its video is
  loaded "whole" (the engine's trailer page then plays it to its end instead of looping it), under the
  canvas over the whole screen. To the worker the trailer is a film as any other: `TrailerHost` makes a
  `PageFilm` of it, `forwardFilm` tells the worker what changes and the worker's `createRemoteFilm` stands
  in for it, with the same messages and the same economy (nothing sent while the controls are hidden). The
  interface is the player's pieces (`src/tv/player/parts.tsx`). Its Play button asks `{ do: 'title' }`.
- **A plain message** (`src/tv/Problem.tsx`): OK or Back sends `back`.
- **What the page has to say** over a worker screen (an episode nobody shares) goes to the worker as
  `{ type: 'say', text }` and shows as its own messages do.
- **No frame of nothing between two worker screens.** The page tells of a screen that leaves the top, or
  the stack, at the end of the turn (`startHost`): when another takes its place in the same turn, the
  worker hears of that one first.

## Risks and how we check them

- **GPU memory:** a texture budget in the renderer, with decoded backdrops limited as in
  `docs/loading.md`. Measured on the TV.
- **Text quality** of the canvas text engine against the browser's: compare in screenshots. SDF fonts
  can come later if needed.
- **The logo's reel glyph (SVG):** drawn to a canvas in the worker, or pre-rendered at build time.
- **Input while YouTube loads:** keys reach the worker through the main thread, so during a player's
  first load they arrive late. One persistent player loads once, at an idle moment.
- **Library changes:** `@solidtv/*` versions are pinned; the `WorkerPlatform` depends on the
  `Platform` interface only.
