// The desktop app: an Electron window on the screens, with the engine running in this process.
//   npm run desktop
// The engine's cache lives in the app's own data folder (on a Mac: ~/Library/Application Support/BingeIt).
import { app, BrowserWindow, dialog } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveApp } from '../serve-app.mjs';
import { remuxRoutes } from './remux.mjs';

// ffmpeg: beside the packed app's other resources (package.json's build), or as its package places it.
const ffmpeg = app.isPackaged ? join(process.resourcesPath, 'ffmpeg') : createRequire(import.meta.url)('ffmpeg-static');

app.setName('BingeIt');
// For testing beside an installed copy: another data folder.
if (process.env.BINGEIT_USERDATA) app.setPath('userData', process.env.BINGEIT_USERDATA);
let running;

async function open() {
  // A trailer's sound comes with its picture (the page shows it late: see the styles below).
  process.env.BINGEIT_TRAILER_QUIET_MS = '4400';
  running ??= await serveApp({
    app: fileURLToPath(new URL('../../dist/app', import.meta.url)),
    dataDir: join(app.getPath('userData'), 'data'),
    routes: remuxRoutes(ffmpeg),
    // Tells the page's player of the converter (src/ui/player/video-player.ts).
    // And lets the stage fill a window of any shape (the screens are sized from these two); shows what can
    // be clicked; and hides a resting pointer over a film (src/ui/remote/pointer.ts marks the page).
    head:
      '<script>window.bingeitRemux = location.origin + "/remux";</script>' +
      // (the TV's wide side margin keeps clear of a television's edges: a window needs far less)
      '<style>html { --canvas-w: 100vw !important; --canvas-h: 100vh !important; --gutter: calc(48 * var(--u)) !important; } ' +
      '.tile, .tab, .chip, .btn, .key, .opt, .ep, .cell, .person, .pbar { cursor: pointer; } ' +
      'html.pointer-idle body.playing, html.pointer-idle body.playing * { cursor: none !important; } ' +
      // YouTube draws its own title and buttons over a trailer for about 4 s after every start: a trailer
      // shows once they are gone (its sound starts at once; the still picture stays until then).
      '.yt.on { transition: opacity 600ms ease-out 4400ms, visibility 0s 4400ms !important; }</style>',
  });
  const window = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    useContentSize: true,
    backgroundColor: '#0a0a10',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // The screens are a page like any other: nothing of this computer is handed to them.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await window.loadURL(running.screens);
}

// Not awaited here: Electron holds the ready event until this module has finished loading.
void app.whenReady().then(open).catch((error) => {
  // Most often: another copy is running and has the engine's port.
  dialog.showErrorBox('BingeIt could not start', `${error.message}\n\nIs BingeIt already open?`);
  app.quit();
});
app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && void open());
app.on('window-all-closed', () => app.quit());
app.on('will-quit', (event) => {
  if (!running) return;
  event.preventDefault();
  const stopping = running;
  running = undefined;
  void stopping.stop().finally(() => app.quit());
});
