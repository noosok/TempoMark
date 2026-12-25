import { parseFile } from 'music-metadata';
import { app, BrowserWindow, net, protocol, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

protocol.registerSchemesAsPrivileged([
  { scheme: 'tempo', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
if (process.platform === 'win32') app.setAppUserModelId('TempoMark');

const assets = new Map([
  ['/index.html', 'ui/index.html'],
  ['/style.css', 'ui/style.css'],
  ['/renderer.js', 'dist/renderer.js'],
  ['/osu.js', 'dist/osu.js'],
  ['/rhm.js', 'dist/rhm.js'],
  ['/player.js', 'dist/player.js'],
  ['/icons.js', 'dist/icons.js'],
  ['/click.wav', 'ui/click.wav'],
  ['/worker.js', 'dist/worker.js'],
  ['/analyzer.js', 'dist/analyzer.js'],
  ['/fast-grid.js', 'dist/fast-grid.js'],
  ['/rhythm.js', 'dist/rhythm.js'],
  ['/timing.js', 'dist/timing.js'],
  ['/grid-check.js', 'dist/grid-check.js'],
  ['/history.js', 'dist/history.js'],
  ['/settings.js', 'dist/settings.js'],
  ['/locales.js', 'dist/locales.js'],
  ['/tap-tempo.js', 'dist/tap-tempo.js'],
  ['/equalizer.js', 'dist/equalizer.js'],
  ['/session-cache.js', 'dist/session-cache.js'],
]);

const selectedFiles = new Set<string>();

async function createWindow(): Promise<void> {
  ipcMain.handle('reveal-song', (_event, path: unknown) => {
    if (typeof path === 'string' && selectedFiles.has(path)) shell.showItemInFolder(path);
  });
  ipcMain.handle('song-metadata', async (_event, path: unknown) => {
    if (typeof path !== 'string' || !/\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i.test(path)) return { path: '' };
    selectedFiles.add(path);
    try {
      const metadata = await parseFile(path, { skipCovers: false, duration: false });
      const picture = metadata.common.picture?.[0];
      return { path, cover: picture && ['image/jpeg', 'image/png', 'image/webp'].includes(picture.format)
        ? 'data:' + picture.format + ';base64,' + Buffer.from(picture.data).toString('base64') : undefined };
    } catch { return { path }; }
  });
  protocol.handle('tempo', request => {
    const url = new URL(request.url);
    const asset = url.hostname === 'app' && assets.get(url.pathname);
    return asset
      ? net.fetch(pathToFileURL(join(app.getAppPath(), asset)).href)
      : new Response(null, { status: 404 });
  });

  const window = new BrowserWindow({
    show: false,
    width: 880, height: 710, minWidth: 520, minHeight: 540,
    backgroundColor: '#111111',
    icon: join(app.getAppPath(), 'ui', process.platform === 'win32' ? 'app-icon.ico' : 'app-icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: join(app.getAppPath(), 'dist/preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  window.setMenu(null);
  let closeAllowed = false;
  let closing = false;
  let fadeFrame: ReturnType<typeof setInterval> | undefined;
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;
  const stopFade = () => {
    clearInterval(fadeFrame);
    clearTimeout(fadeTimer);
  };
  const fadeTo = (opacity: number, complete?: () => void) => {
    stopFade();
    const from = window.getOpacity();
    const started = performance.now();
    fadeFrame = setInterval(() => {
      if (window.isDestroyed()) { stopFade(); return; }
      const progress = Math.min(1, (performance.now() - started) / 100);
      const smooth = progress * progress * (3 - 2 * progress);
      window.setOpacity(from + (opacity - from) * smooth);
    }, 16);
    fadeTimer = setTimeout(() => {
      stopFade();
      if (window.isDestroyed()) return;
      window.setOpacity(opacity);
      complete?.();
    }, 100);
  };
  window.setOpacity(0);
  window.once('ready-to-show', () => {
    if (closing) return;
    window.show();
    fadeTo(1);
  });
  window.on('close', event => {
    if (closeAllowed) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    fadeTo(0, () => {
      closeAllowed = true;
      window.close();
    });
  });
  window.on('closed', stopFade);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  await window.loadURL('tempo://app/index.html');
}

void app.whenReady().then(createWindow).catch(error => {
  console.error(error);
  app.exit(1);
});

app.on('window-all-closed', () => app.quit());

