// The desktop app: an Electron window on the screens, with the engine running in this process.
//   npm run desktop
// The engine's cache lives in the app's own data folder (on a Mac: ~/Library/Application Support/BingeIt).
import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { serveApp } from '../serve-app.mjs';

app.setName('BingeIt');
let running;

async function open() {
  running ??= await serveApp({ dataDir: join(app.getPath('userData'), 'data') });
  const window = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 360,
    backgroundColor: '#0a0a10',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // The screens are a page like any other: nothing of this computer is handed to them.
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
