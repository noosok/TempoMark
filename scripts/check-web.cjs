// Browser smoke test: no Electron preload, local files, or autoplay exemption.
const { app, BrowserWindow } = require('electron');
const { createServer } = require('node:http');
const { readFile, mkdtemp } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { resolve, extname } = require('node:path');

let server, window;
const watchdog = setTimeout(() => { console.error('Web check timed out'); app.exit(1); }, 60000);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.wav': 'audio/wav' };
(async () => {
  app.setPath('userData', await mkdtemp(resolve(tmpdir(), 'tempomark-web-')));
  await app.whenReady();
  const root = resolve('docs');
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/TempoMark/')) { res.writeHead(404).end(); return; }
    const filename = resolve(root, decodeURIComponent(url.pathname.slice('/TempoMark/'.length)) || 'index.html');
    if (!filename.startsWith(root + require('node:path').sep)) { res.writeHead(403).end(); return; }
    try { const data = await readFile(filename); res.writeHead(200, { 'Content-Type': mime[extname(filename)] || 'application/octet-stream' }); res.end(data); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  window = new BrowserWindow({ show: false, width: 880, height: 710, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [];
  window.webContents.on('console-message', (_event, _level, message) => {
    if (/Uncaught|Could not start|Could not load metronome/.test(message)) errors.push(message);
  });
  await window.loadURL(`http://127.0.0.1:${server.address().port}/TempoMark/`);
  const result = await window.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    for (let i = 0; i < 200 && !document.getElementById('eq-controls').children.length; i++) await wait(25);
    if (document.getElementById('eq-controls').children.length !== 11) throw Error('EQ did not initialize');
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 200 && !navigator.serviceWorker.controller; i++) await wait(25);
    if (!navigator.serviceWorker.controller) throw Error('Service worker did not take control');
    const samples = 22000 * 12, bytes = new ArrayBuffer(44 + samples * 2), view = new DataView(bytes);
    const str = (at, text) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
    str(0,'RIFF'); view.setUint32(4,bytes.byteLength-8,true); str(8,'WAVE'); str(12,'fmt ');
    view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
    view.setUint32(24,22000,true); view.setUint32(28,44000,true); view.setUint16(32,2,true); view.setUint16(34,16,true);
    str(36,'data'); view.setUint32(40,bytes.byteLength-44,true);
    for(let i=0;i<samples;i++) { const phase=(i/22000)%0.5; view.setInt16(44+i*2,phase<0.025 ? Math.sin(i/22000*2*Math.PI*1000)*Math.exp(-phase*180)*24000 : 0,true); }
    const file = new File([bytes], 'web-check.wav', {type:'audio/wav'});
    await window.songMetadata.read(file);
    const transfer = new DataTransfer(); transfer.items.add(file);
    document.getElementById('file').files=transfer.files;
    document.getElementById('file').dispatchEvent(new Event('change'));
    for(let i=0;i<500 && document.getElementById('loaded-player').hidden;i++) await wait(25);
    if(document.getElementById('loaded-player').hidden) throw Error(document.getElementById('status').textContent || 'Audio failed');
    const bpm=Number(document.getElementById('main-bpm').textContent);
    if(Math.abs(bpm-120)>1) throw Error('Unexpected BPM: '+bpm);
    return { bpm, offlineReady: !!navigator.serviceWorker.controller, covers: true };
  })()`);
  const playback = await window.webContents.executeJavaScript(`(async () => {
    document.getElementById('music-volume').value='0'; document.getElementById('music-volume').dispatchEvent(new Event('input'));
    document.getElementById('play').click(); await new Promise(resolve=>setTimeout(resolve,250));
    const clock=document.getElementById('clock').textContent;
    document.getElementById('play').click();
    if(clock==='0:00.000') throw Error('Audio did not play after user gesture');
    return clock;
  })()`, true);
  await window.webContents.executeJavaScript(`(async () => {
    const cover = document.getElementById('song-cover');
    const play = document.getElementById('play');
    cover.src = new URL('./app-icon.png', location.href).href;
    cover.hidden = false;
    await cover.decode();
    for (const scale of [1, 1.2]) {
      play.style.setProperty('--avatar-scale', String(scale));
      const image = cover.getBoundingClientRect();
      const frame = document.querySelector('.cover-visual').getBoundingClientRect();
      const imageCenter = (image.left + image.right) / 2;
      const frameCenter = (frame.left + frame.right) / 2;
      if (Math.abs(imageCenter - frameCenter) > 0.5 || Math.abs((image.top + image.bottom - frame.top - frame.bottom) / 2) > 0.5) throw Error('Cover is shifted inside its frame');
    }
    play.style.removeProperty('--avatar-scale');
  })()`);
  const exportedRhm = resolve(app.getPath('userData'), 'export-check.rhm');
  const download = new Promise((resolve, reject) => {
    window.webContents.session.once('will-download', (_event, item) => {
      item.setSavePath(exportedRhm);
      item.once('done', (_event, state) => state === 'completed' ? resolve() : reject(Error('RHM download: ' + state)));
    });
  });
  await window.webContents.executeJavaScript("document.getElementById('export-rhm').click()", true);
  await download;
  const { unzipSync, strFromU8 } = require('fflate');
  const rhm = unzipSync(await readFile(exportedRhm));
  const map = JSON.parse(strFromU8(rhm.map));
  if (map.TimingPoints[0].Bpm !== 120 || map.Notes.length !== 0 || map.Difficulty !== 1 || 'HitSounds' in map || 'HitSoundIndices' in map || strFromU8(rhm.audio.subarray(0, 4)) !== 'RIFF') throw Error('Invalid RHM download');
  window.setSize(390, 844);
  const mobile = await window.webContents.executeJavaScript(`new Promise(resolve=>setTimeout(()=>{
    const rect=document.getElementById('player').getBoundingClientRect();
    resolve({width:innerWidth,content:document.documentElement.scrollWidth,playerRight:rect.right});
  },100))`);
  if (mobile.content > mobile.width + 1 || mobile.playerRight > mobile.width + 1) throw Error('Mobile overflow: '+JSON.stringify(mobile));
  await server.close();
  await new Promise((resolve, reject) => {
    window.webContents.once('did-finish-load', resolve);
    window.webContents.once('did-fail-load', (_event, code, text) => reject(Error('Offline reload failed: '+code+' '+text)));
    window.reload();
  });
  const offline = await window.webContents.executeJavaScript(`(async () => {
    for(let i=0;i<200 && !document.getElementById('eq-controls').children.length;i++) await new Promise(resolve=>setTimeout(resolve,25));
    if(document.getElementById('eq-controls').children.length!==11) throw Error('Offline UI did not initialize');
    const response=await fetch('./click.wav'); if(!response.ok) throw Error('Offline metronome asset missing');
    return true;
  })()`);
  if (errors.length) throw Error(errors.join('\n'));
  console.log(JSON.stringify({ ...result, playback, rhmExport: true, mobile, offlineReload: offline }));
  clearTimeout(watchdog); window.destroy(); app.exit(0);
})().catch(error => { console.error(error); clearTimeout(watchdog); server?.close(); window?.destroy(); app.exit(1); });
