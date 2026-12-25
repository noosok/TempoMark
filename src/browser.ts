import { parseBlob } from 'music-metadata';

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const browserWindow = window as unknown as {
  songMetadata: { read(file: File): Promise<{ cover?: string }> };
  interfaceSettings: { setScale(scale: number): void };
};

browserWindow.interfaceSettings = {
  setScale(scale) {
    if ([80, 90, 100, 110, 120].includes(scale)) document.documentElement.style.zoom = String(scale / 100);
  },
};
browserWindow.songMetadata = {
  async read(file) {
    const metadata = await parseBlob(file, { duration: false });
    const picture = metadata.common.picture?.[0];
    if (!picture || !['image/jpeg', 'image/png', 'image/webp'].includes(picture.format)) return {};
    let binary = '';
    for (let i = 0; i < picture.data.length; i += 8192) {
      binary += String.fromCharCode(...picture.data.subarray(i, i + 8192));
    }
    return { cover: `data:${picture.format};base64,${btoa(binary)}` };
  },
};

void import('./renderer.js').then(() => {
  const status = document.getElementById('web-status')!;
  const install = document.getElementById('install-app') as HTMLButtonElement;
  let offlineReady = false;
  let installPrompt: InstallPrompt | undefined;
  const update = () => {
    status.textContent = offlineReady
      ? (navigator.onLine ? 'Ready for offline use · Audio stays on your device' : 'Offline · Audio stays on your device')
      : 'Audio stays on your device';
  };
  update();
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); installPrompt = event as InstallPrompt; install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = undefined; install.hidden = true;
    await prompt.prompt(); await prompt.userChoice;
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; installPrompt = undefined; });
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => { offlineReady = true; update(); })
      .catch(() => { status.textContent = 'Offline setup unavailable · Keep this tab online'; });
  }
}).catch(error => {
  console.error(error);
  document.getElementById('web-status')!.textContent = 'Could not start TempoMark. Reload the page to try again.';
});
