// Launch the packaged app with an isolated profile and exercise it through CDP.
const { spawn } = require('node:child_process');
const { mkdtempSync, existsSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { resolve, join } = require('node:path');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const executable = resolve(process.argv[2] || (process.platform === 'win32'
    ? 'release/win-unpacked/TempoMark.exe' : 'release/linux-unpacked/tempomark'));
  const profile = mkdtempSync(join(tmpdir(), 'tempomark-package-'));
  const child = spawn(executable, ['--remote-debugging-port=0', '--user-data-dir=' + profile], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PATH: process.platform === 'win32'
      ? process.env.SystemRoot + '\\System32;' + process.env.SystemRoot : '/usr/bin:/bin' },
  });
  let stderr = '', socket;
  child.stderr.on('data', data => { stderr += data; });
  try {
    let target;
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw new Error('Packaged app exited: ' + stderr);
      const endpoint = stderr.match(/DevTools listening on (ws:\/\/\S+)/)?.[1];
      if (endpoint) {
        const targets = await fetch('http://' + new URL(endpoint).host + '/json/list').then(response => response.json());
        target = targets.find(item => item.url === 'tempo://app/index.html');
        if (target) break;
      }
      await delay(100);
    }
    if (!target) throw new Error('Packaged renderer did not load: ' + stderr);
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    let nextId = 0;
    const requests = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      const request = requests.get(message.id);
      if (!request) return;
      requests.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
    });
    const send = (method, params) => new Promise((resolve, reject) => {
      const id = ++nextId; requests.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
    });
    await delay(250);
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
    let ready = false;
    for (let i = 0; i < 200; i++) {
      try {
        const probe = await send('Runtime.evaluate', { returnByValue: true, expression: "document.readyState === 'complete' && !!document.getElementById('choose') && document.getElementById('eq-controls')?.querySelectorAll('input').length === 11" });
        if (probe.result?.value) { ready = true; break; }
      } catch (error) {
        if (!/context.*destroyed|context.*not found/i.test(error.message)) throw error;
      }
      await delay(50);
    }
    if (!ready) throw Error('Packaged UI did not finish loading: ' + stderr);
    const result = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
      const get = id => document.getElementById(id);
      for (let i = 0; i < 200 && (!get('choose') || get('eq-controls')?.querySelectorAll('input').length !== 11); i++) await new Promise(resolve => setTimeout(resolve, 40));
      if (document.querySelector('h1')?.textContent !== 'TempoMark' || !get('choose')) throw Error('Missing app UI');
      if (get('eq-controls').querySelectorAll('input').length !== 11) throw Error('EQ did not initialize');
      const bytes = new ArrayBuffer(44 + 22000 * 12 * 2), view = new DataView(bytes);
      const str = (at, text) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
      str(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, 22000, true); view.setUint32(28, 44000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      str(36, 'data'); view.setUint32(40, bytes.byteLength - 44, true);
      for (let i = 0; i < 22000 * 12; i++) {
        const phase = (i / 22000) % 0.5;
        view.setInt16(44 + i * 2, phase < 0.025 ? Math.sin(i / 22000 * 2 * Math.PI * 1000) * Math.exp(-phase * 180) * 24000 : 0, true);
      }
      const transfer = new DataTransfer(); transfer.items.add(new File([bytes], 'package-check.wav', { type: 'audio/wav' }));
      get('file').files = transfer.files; get('file').dispatchEvent(new Event('change'));
      for (let i = 0; i < 150 && get('loaded-player').hidden; i++) await new Promise(resolve => setTimeout(resolve, 40));
      if (get('loaded-player').hidden) throw Error('Packaged audio/worker failed: ' + get('status').textContent);
      const sliders = ['music-volume', 'click-volume', 'division', 'playback-speed'].map(id => get(id).getBoundingClientRect());
      const [music, click, division, speed] = sliders;
      if (innerWidth > 390 && (music.x !== speed.x || click.x !== division.x || music.y !== click.y ||
          speed.y !== division.y || music.x <= click.right || speed.y <= music.bottom || music.height < 20))
        throw Error('Expected two aligned pairs of sliders');
      if (!get('click-volume').parentElement.contains(get('metronome'))) throw Error('Metronome switch is separated');
      if (innerWidth > 755 && get('player').offsetHeight !== 161) throw Error('Unexpected player height');
      const size = () => [get('loaded-player').offsetWidth, get('loaded-player').offsetHeight, get('wave').offsetWidth].join('/');
      const originalSize = size();
      const large = get('wave');
      if (get('wave-detail').hidden || get('player').querySelectorAll('canvas#wave,canvas#wave-large').length !== 1 || large.clientWidth < get('loaded-player').clientWidth * 0.95) throw Error('Expected one full-width waveform');
      const tools = get('track-extra');
      if (tools.open || get('wave-resize') || large.clientHeight !== 67) throw Error('Expected fixed height and closed toolbar');
      const top = large.getBoundingClientRect().top;
      tools.querySelector('summary').click();
      if (!tools.open || large.getBoundingClientRect().top !== top || size() !== originalSize) throw Error('Toolbar moved waveform');
      for (const id of ['tap-bpm','restart-moment','toggle-drag','toggle-grid','open-audio-settings']) {
        const button = get(id);
        if (!tools.contains(button) || !button.offsetWidth || button.disabled) throw Error('Missing tool ' + id);
        button.click();
        if (id === 'open-audio-settings') {
          if (!get('audio-panel').open) throw Error('Audio settings did not open');
          get('audio-panel').close();
        } else if (id !== 'tap-bpm') {
          if (button.getAttribute('aria-pressed') !== 'true') throw Error('Cannot enable ' + id);
          button.click();
        }
      }
      const range = get('seek');
      range.dispatchEvent(new WheelEvent('wheel', {ctrlKey:true, deltaY:-100, bubbles:true, cancelable:true}));
      if (Number(range.max) >= 12 || get('wave-zoom').textContent === '×1.0') throw Error('Wave zoom mismatch');
      range.dispatchEvent(new WheelEvent('wheel', {ctrlKey:true, deltaY:100, bubbles:true, cancelable:true}));
      range.value = '1';
      range.dispatchEvent(new Event('input'));
      if (get('clock').textContent !== '0:01.000') throw Error('Wave seek mismatch');
      range.value = '0';
      range.dispatchEvent(new Event('input'));
      const offset = () => get('segments').rows[0].cells[3].querySelector('input');
      if (!document.querySelector('.grid-error.good')) throw Error('Missing beat check');
      offset().value = '40';
      offset().dispatchEvent(new Event('change'));
      if (get('auto-offset').disabled) throw Error('Offset correction unavailable');
      get('auto-offset').click();
      if (Math.abs(offset().valueAsNumber) > 2) throw Error('Correction missed the click track');
      get('music-volume').value = '0'; get('music-volume').dispatchEvent(new Event('input'));
      get('play').click(); await new Promise(resolve => setTimeout(resolve, 180));
      if (get('clock').textContent === '0:00.000') throw Error('Playback clock did not advance');
      if (get('export-rhm').disabled) throw Error('RHM export unavailable');
      get('export-rhm').click();
      return { ready: true, audioLoaded: true, playbackClock: get('clock').textContent, eqControls: 11 };
    })()` });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    if (process.env.TEMPOMARK_PREVIEW) {
      const screenshot = await send('Page.captureScreenshot', { format: 'png' });
      require('node:fs').writeFileSync(process.env.TEMPOMARK_PREVIEW, Buffer.from(screenshot.data, 'base64'));
    }
    const exported = join(profile, 'package-check.rhm');
    for (let i = 0; i < 100 && !existsSync(exported); i++) await delay(50);
    if (!existsSync(exported)) throw Error('RHM download missing from packaged app');
    const { unzipSync, strFromU8 } = require('fflate');
    const archive = unzipSync(readFileSync(exported));
    const map = JSON.parse(strFromU8(archive.map));
    if (map.Mappers.length || map.CustomDifficultyName || map.SongName !== 'package-check') throw Error('Unexpected map attribution');
    if (map.TimingPoints[0]?.Bpm !== 120 || map.Notes.length !== 0 || map.Difficulty !== 1 || 'HitSounds' in map || 'HitSoundIndices' in map) throw Error('Packaged RHM export invalid');
    console.log(JSON.stringify({ ...result.result.value, rhmExport: true }));
    await send('Runtime.evaluate', { expression: 'window.close()' }).catch(() => {});
  } finally {
    socket?.close();
    await delay(250);
    if (child.exitCode === null) child.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
