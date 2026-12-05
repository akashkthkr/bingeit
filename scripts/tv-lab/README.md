# Measuring on the TV (development builds of the WebGL app)

The TV opens Chromium's inspector for a development app: `inspect.sh` relaunches "BingeIt WebGL" with it,
forwards it to `127.0.0.1:9300`, mutes the TV and checks the `dev: muted` line. The debug bridge drops once
after the launch; the script connects again. (Keep the TV muted: `APP=tv-gl scripts/remote.sh mute`.)

| Tool | What it tells |
|---|---|
| `video-costs.mjs <base> <plan>` | What a video's start, switch, stop, hide and pause cost the page's thread and the worker's frames (`video`, `videoHidden`, `videoAhead`, `youtube`, `ytflow`, `ytstyle`, `avplay`). |
| `youtube-cost.mjs <base> '<json>'` | One YouTube start's blocks on the page's thread, for a given embed page (`youtube-variants.html`, served from the laptop) and size. |
| `frames.mjs <base> <engine> <keys> <gap>` | Every worker frame around presses: the late ones and when. |
| `gl-calls.mjs` | The same, with the WebGL uploads, compiles and deletions in between. |
| `worker-profile.mjs` | A CPU profile of the worker around presses, and what ran in each late frame. |
| `trace.mjs` + `trace-summary.py` | A Chromium trace of every thread (the TV runs single-process: page, worker, compositor, GPU). |
| `eval-page.mjs <base> '<expr>'` | Runs an expression in the app's page. |
| `compare-launch.mjs`, `compare-images.mjs`, `compare-keys.mjs` | Either app (`BingeItApp` or `BingeItWGL`), cold-launched and timed the same way: launch screen and Home; each startup picture asked and arrived; key to frame and late frames for the same presses. (The inspector cannot take screenshots on this TV: the call never returns.) |
| `browse.py` | A realistic browse of Home (60 presses, rests 0.25-6 s) and its press-to-frame from the worker's probe. |

Every tool reads the TV's address from `TV` (the environment, or `.env.local`: see `.env.example`).
