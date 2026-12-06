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
  running ??= await serveApp({
    app: fileURLToPath(new URL('../../dist/app', import.meta.url)),
    dataDir: join(app.getPath('userData'), 'data'),
    routes: remuxRoutes(ffmpeg),
    // Tells the page's player of the converter (src/ui/player/video-player.ts).
    // And keeps the 16:9 stage in the middle of a window of another shape (full screen on most laptops),
    // black around it: the screens are laid out from the stage's top left corner.
    head:
      '<script>window.bingeitRemux = location.origin + "/remux";</script>' +
      '<style>html { background: #000; } body { position: absolute; overflow: hidden; width: calc(1920 * var(--u)); height: calc(1080 * var(--u)); left: calc((100vw - 1920 * var(--u)) / 2); top: calc((100vh - 1080 * var(--u)) / 2); transform: translateZ(0); }</style>',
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
  // The screens are drawn on a 16:9 stage that scales with the window: the window keeps that shape.
  window.setAspectRatio(16 / 9);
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
