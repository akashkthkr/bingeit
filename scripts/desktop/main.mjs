// The desktop app: an Electron window on the screens, with the engine running in this process.
//   npm run desktop
// The engine's cache lives in the app's own data folder (on a Mac: ~/Library/Application Support/BingeIt).
import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serveApp } from '../serve-app.mjs';
import { remuxRoutes } from './remux.mjs';

// ffmpeg: beside the packed app's other resources (package.json's build), or as its package places it.
const ffmpeg = app.isPackaged ? join(process.resourcesPath, 'ffmpeg') : createRequire(import.meta.url)('ffmpeg-static');

app.setName('BingeIt');
let running;

async function open() {
  running ??= await serveApp({
    app: fileURLToPath(new URL('../../dist/app', import.meta.url)),
    dataDir: join(app.getPath('userData'), 'data'),
    routes: remuxRoutes(ffmpeg),
    // Tells the page's player of the converter (src/ui/player/video-player.ts).
    head: '<script>window.bingeitRemux = location.origin + "/remux";</script>',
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
void app.whenReady().then(open);
app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && void open());
app.on('window-all-closed', () => app.quit());
app.on('will-quit', (event) => {
  if (!running) return;
  event.preventDefault();
  const stopping = running;
  running = undefined;
  void stopping.stop().finally(() => app.quit());
});
