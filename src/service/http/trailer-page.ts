// The trailer page the engine serves at /trailer.html. The screens load from
// file://, which sends no referrer, and YouTube refuses embeds without one
// (Error 153); this page comes from http://127.0.0.1:8642, which it accepts.
// YouTube's embedded player draws its own controls (pause, previous, next)
// over the video for about 4.1 s after every start, seek or resume, whatever
// the settings (measured, 2026-11-27): a preview reports "clean" only once
// they are gone, and the screens show it only then. Its source runs in the TV's
// web engine (Chromium 85) as written here, so it keeps to plain ES2019.

/**
 * How long after "playing" to wait before showing the video. YouTube's controls are last drawn
 * 4.2-4.4 s after it (measured through this page, five runs); 4.3 s left 0-117 ms to spare,
 * so 4.7 s keeps about half a second for the TV's slower processor.
 */
export const CLEAN_AFTER_MS = 4700;
/** A preview hides this long before its end, so YouTube's end screen never shows; it loops by itself. */
export const HIDE_BEFORE_END_S = 2.5;

/* eslint-disable @typescript-eslint/no-explicit-any -- the browser and YouTube's API, as the page sees them */
/** The page's script: embeds the trailer, reports its state to the screens, takes their commands. */
export function runTrailerPage(win: any, doc: any, cleanAfterMs: number, hideBeforeEndS: number): void {
  const query = new URLSearchParams(win.location.search);
  const id = query.get('v') || '';
  const full = query.get('mode') === 'full';
  let player: any;
  let reveal: any;
  const post = (message: Record<string, unknown>) => win.parent.postMessage(Object.assign({ source: 'bingeit-trailer' }, message), '*');

  win.onYouTubeIframeAPIReady = () => {
    player = new win.YT.Player('player', {
      videoId: id,
      width: '100%',
      height: '100%',
      host: 'https://www.youtube-nocookie.com',
      // Previews autoplay muted and loop by themselves: a play or seek from here would bring YouTube's controls back.
      playerVars: { autoplay: 1, mute: full ? 0 : 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, loop: full ? 0 : 1, playlist: id },
      events: {
        onReady: (event: any) => {
          if (full) event.target.playVideo();
        },
        onStateChange: (event: any) => {
          win.clearTimeout(reveal);
          if (event.data === 1) reveal = win.setTimeout(() => post({ state: 'clean' }), full ? 0 : cleanAfterMs);
          else post({ state: event.data === 0 ? 'ended' : 'hidden' });
        },
        onError: (event: any) => post({ state: 'error', code: event.data }),
      },
    });
    win.setInterval(() => {
      const duration = player.getDuration() || 0;
      const time = player.getCurrentTime() || 0;
      post({ state: 'time', time, duration, playing: player.getPlayerState() === 1 });
      if (!full && duration > 0 && time > duration - hideBeforeEndS) {
        win.clearTimeout(reveal);
        post({ state: 'hidden' });
      }
    }, 500);
  };

  win.addEventListener('message', (event: any) => {
    const message = event.data || {};
    if (!player || message.target !== 'bingeit-trailer') return;
    if (message.cmd === 'play') player.playVideo();
    if (message.cmd === 'pause') player.pauseVideo();
    if (message.cmd === 'seek') player.seekTo(message.to, true);
  });

  const api = doc.createElement('script');
  api.src = 'https://www.youtube.com/iframe_api';
  doc.head.appendChild(api);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const TRAILER_PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>Trailer</title>
<style>html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden}#player{position:absolute;left:0;top:0;width:100%;height:100%}</style>
</head><body><div id="player"></div>
<script>(${runTrailerPage.toString()})(window, document, ${CLEAN_AFTER_MS}, ${HIDE_BEFORE_END_S});</script>
</body></html>`;
