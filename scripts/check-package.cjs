// Launch the packaged app with an isolated profile and exercise it through CDP.
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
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
    const result = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
      const get = id => document.getElementById(id);
      if (document.querySelector('h1')?.textContent !== 'TempoMark' || !get('choose')) throw Error('Missing app UI');
      if (get('eq-controls').querySelectorAll('input').length !== 11) throw Error('EQ did not initialize');
      const bytes = new ArrayBuffer(44 + 22000 * 2), view = new DataView(bytes);
      const str = (at, text) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
      str(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, 22000, true); view.setUint32(28, 44000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      str(36, 'data'); view.setUint32(40, bytes.byteLength - 44, true);
      const transfer = new DataTransfer(); transfer.items.add(new File([bytes], 'package-check.wav', { type: 'audio/wav' }));
      get('file').files = transfer.files; get('file').dispatchEvent(new Event('change'));
      for (let i = 0; i < 150 && get('loaded-player').hidden; i++) await new Promise(resolve => setTimeout(resolve, 40));
      if (get('loaded-player').hidden) throw Error('Packaged audio/worker failed: ' + get('status').textContent);
      get('music-volume').value = '0'; get('music-volume').dispatchEvent(new Event('input'));
      get('play').click(); await new Promise(resolve => setTimeout(resolve, 180));
      if (get('clock').textContent === '0:00.000') throw Error('Playback clock did not advance');
      return { ready: true, audioLoaded: true, playbackClock: get('clock').textContent, eqControls: 11 };
    })()` });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    console.log(JSON.stringify(result.result.value));
    await send('Runtime.evaluate', { expression: 'window.close()' }).catch(() => {});
  } finally {
    socket?.close();
    await delay(250);
    if (child.exitCode === null) child.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
