// Exercise the actual renderer in a separate hidden Electron window and profile.
const { app, BrowserWindow, protocol, net, ipcMain } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
app.setPath('userData', mkdtempSync(join(tmpdir(), 'tempomark-settings-')));
protocol.registerSchemesAsPrivileged([{ scheme: 'tempo', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.whenReady().then(async () => {
  ipcMain.handle('song-metadata', () => ({}));
  protocol.handle('tempo', async request => {
    const path = new URL(request.url).pathname.slice(1);
    if (!/^[\w.-]+$/.test(path)) return new Response(null, { status: 404 });
    const response = await net.fetch(pathToFileURL(join(__dirname, '..', /\.(html|css|wav)$/.test(path) ? 'ui' : 'dist', path)).href);
    return response;
  });
  const win = new BrowserWindow({ show: false, width: 880, height: 710,
    webPreferences: { offscreen: true, preload: join(__dirname, '..', 'dist/preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [];
  win.webContents.setAudioMuted(true);
  win.webContents.on('render-process-gone', (_event, details) => console.error('Renderer stopped:', details));
  win.webContents.on('console-message', event => { if (event.level === 'error') { errors.push(event.message); console.error(event.message); } });
  win.webContents.on('did-fail-load', (_event, code, description, url) => console.error('Load failed:', code, description, url));
  await win.loadURL('tempo://app/index.html');
  const result = await win.webContents.executeJavaScript(`(async () => {
    const preferences = new Proxy({}, { get: (_, key) => JSON.parse(localStorage.getItem('tempomark.settings') || '{}')[key] });
    const get = id => document.getElementById(id);
    const check = (value, name) => { if (!value) throw new Error(name); };
    const change = (id, value) => { get(id).value = value; get(id).dispatchEvent(new Event('change')); };
    get('open-settings').click();
    check(get('settings-panel').open, 'panel opens');
    get('settings-language-trigger').click();
    check(!get('settings-language-options').hidden, 'custom dropdown opens');
    get('settings-language-options').querySelector('[data-value="ru"]').click();
    check(get('settings-language-options').hidden, 'custom dropdown closes on selection');
    check(get('choose').textContent === 'Выбрать файл', 'Russian translation');
    change('settings-scale', '120');
    check(preferences.scale === 120, 'interface scale');
    get('key-playback').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', ctrlKey: true, cancelable: true }));
    check(preferences.keys.playback.code === 'KeyP' && preferences.keys.playback.ctrl, 'custom playback binding');
    check(preferences.keys.playback.code !== 'Space', 'old binding removed');
    get('key-playback').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', ctrlKey: true, cancelable: true }));
    check(get('settings-message').textContent.length > 0 && preferences.keys.playback.code === 'KeyP', 'conflict rejected');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', ctrlKey: true, cancelable: true }));
    for (const [code, key] of [['Enter', 'Enter'], ['Tab', 'Tab'], ['Backspace', 'Backspace'], ['Backquote', String.fromCharCode(96)], ['NumpadAdd', '+']]) {
      get('key-playback').click();
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key, cancelable: true }));
      check(preferences.keys.playback.code === code, 'arbitrary key ' + code);
    }
    get('key-playback').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'MetaRight', key: 'Meta', metaKey: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'MetaRight', key: 'Meta', cancelable: true }));
    check(preferences.keys.playback.code === 'MetaRight', 'standalone modifier');
    get('key-playback').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', ctrlKey: true, cancelable: true }));
    get('key-division').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'q' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'q' }));
    get('key-repeatMoment').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backspace', key: 'Backspace', cancelable: true }));
    check(preferences.keys.repeatMoment.code === 'Backspace', 'custom repeat key');
    for (const [code, title] of [['pl', 'Ustawienia'], ['de', 'Einstellungen'], ['fr', 'Paramètres'], ['tr', 'Ayarlar'], ['es', 'Ajustes'], ['pt-BR', 'Configurações'], ['it', 'Impostazioni'], ['ja', '設定']]) {
      get('settings-language-trigger').click();
      get('settings-language-options').querySelector('[data-value="' + code + '"]').click();
      check(get('settings-title').textContent === title && document.documentElement.lang === code, 'language ' + code);
      check(JSON.parse(localStorage.getItem('tempomark.settings')).language === code, 'persist language ' + code);
    }
    change('settings-language', 'ru');
    check(JSON.parse(localStorage.getItem('tempomark.settings')).keys.playback.code === 'KeyP', 'settings persisted');
    get('close-settings').click();
    await new Promise(resolve => setTimeout(resolve, 180));
    check(!get('settings-panel').open, 'panel closes');
    return { language: preferences.language, scale: preferences.scale, playback: preferences.keys.playback.code };
  })()`);
  if (Math.abs(win.webContents.getZoomFactor() - 1.2) > 0.001) throw new Error('native interface scale');
  await win.webContents.reload();
  await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
  const restored = await win.webContents.executeJavaScript(`(async () => {
    const preferences = JSON.parse(localStorage.getItem('tempomark.settings'));
    if (preferences.language !== 'ru' || preferences.scale !== 120 || preferences.keys.playback.code !== 'KeyP') throw new Error('restore after reload');
    document.getElementById('open-settings').click();
    document.getElementById('settings-language-trigger').click();
    return true;
  })()`);
  await new Promise(resolve => setTimeout(resolve, 400));
  console.log(await win.webContents.executeJavaScript(`JSON.stringify({bounds: document.getElementById('settings-panel').getBoundingClientRect().toJSON(), width: innerWidth, height: innerHeight, transform: getComputedStyle(document.getElementById('settings-panel')).transform})`));
  const screenshot = await win.webContents.capturePage();
  writeFileSync(join(tmpdir(), 'tempomark-settings.png'), screenshot.toPNG());
  await win.webContents.executeJavaScript(`document.getElementById('reset-settings').click()`);
  const reset = await win.webContents.executeJavaScript(`(async () => {
    const preferences = JSON.parse(localStorage.getItem('tempomark.settings'));
    return preferences.language === 'en' && preferences.scale === 100 && preferences.keys.playback.code === 'Space';
  })()`);
  if (!reset || errors.length) throw new Error(JSON.stringify({ reset, errors }));
  await win.webContents.executeJavaScript(`(async () => {
    const get = id => document.getElementById(id);
    const check = (value, name) => { if (!value) throw new Error(name); };
    get('close-settings').click();
    await new Promise(resolve => setTimeout(resolve, 180));
    get('track-extra').open = true;
    get('open-audio-settings').click();
    check(get('audio-panel').open, 'left sound panel opens');
    get('eq-band-1').value = '8'; get('eq-band-1').dispatchEvent(new Event('input'));
    check(get('eq-value-1').textContent === '+8' && JSON.parse(localStorage.getItem('tempomark.equalizer')).bands[0] === 8, 'EQ gain and persistence');
    get('eq-enabled').checked = false; get('eq-enabled').dispatchEvent(new Event('change'));
    check(get('eq-band-1').disabled && JSON.parse(localStorage.getItem('tempomark.equalizer')).bands[0] === 8, 'bypass preserves gains');
    get('eq-enabled').checked = true; get('eq-enabled').dispatchEvent(new Event('change'));
    check(!get('eq-band-1').disabled && get('eq-band-1').value === '8', 'reenable restores gains');
    get('eq-preset').value = 'Rock'; get('eq-preset').dispatchEvent(new Event('change'));
    check(get('eq-preset-trigger-value').textContent === 'Rock' && get('eq-band-1').value === '4', 'EQ preset and custom dropdown');
    get('reset-eq').click();
    check([...get('eq-controls').querySelectorAll('input')].every(input => input.value === '0'), 'flat EQ reset');
    get('close-audio-settings').click();
    // Load a short generated WAV through the real file import and worker.
    const wav = new ArrayBuffer(44 + 22000 * 3 * 2), view = new DataView(wav);
    const str = (at, value) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
    str(0, 'RIFF'); view.setUint32(4, wav.byteLength - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 22000, true); view.setUint32(28, 44000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, wav.byteLength - 44, true);
    for (let i = 0; i < 22000 * 3; i++) {
      const seconds = i / 22000, phase = seconds % 0.5;
      const sample = phase < 0.14 ? Math.sin(seconds * 2 * Math.PI * 96) * 0.8 * Math.exp(-phase * 12) : 0;
      view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
    }
    const transfer = new DataTransfer(); transfer.items.add(new File([wav], 'tools-check.wav', { type: 'audio/wav' }));
    get('file').files = transfer.files; get('file').dispatchEvent(new Event('change'));
    for (let i = 0; i < 100 && get('loaded-player').hidden; i++) await new Promise(resolve => setTimeout(resolve, 50));
    check(!get('loaded-player').hidden, 'audio loaded for tools');
    get('seek').value = '1.234'; get('seek').dispatchEvent(new Event('input'));
    check(!get('mark-position') && !get('marker-table'), 'markers removed');
    get('tap-bpm').click(); await new Promise(resolve => setTimeout(resolve, 500)); get('tap-bpm').click();
    check(/^[0-9]+[.][0-9]{2} BPM$/.test(get('tap-result').textContent), 'Tap BPM output');
    get('open-audio-settings').click();
    get('eq-preset').value = 'Rock'; get('eq-preset').dispatchEvent(new Event('change'));
    get('reset-eq').dataset.spaceClicks = '0';
    get('reset-eq').addEventListener('click', () => get('reset-eq').dataset.spaceClicks = String(Number(get('reset-eq').dataset.spaceClicks) + 1));
    get('reset-eq').focus();
  })()`);
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
  await new Promise(resolve => setTimeout(resolve, 100));
  const playing = await win.webContents.executeJavaScript(`document.getElementById('play').getAttribute('aria-label') === 'Pause'`);
  if (!playing) throw new Error('Space should start music even with a settings button focused');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
  await new Promise(resolve => setTimeout(resolve, 80));
  const keyboard = await win.webContents.executeJavaScript(`document.getElementById('reset-eq').dataset.spaceClicks === '0' && document.getElementById('play').getAttribute('aria-label') === 'Play' && document.getElementById('eq-band-1').value === '4'`);
  if (!keyboard) throw new Error('Space triggered a focused button or failed to pause');
  const avatarPulse = await win.webContents.executeJavaScript(`(async () => {
    const get = id => document.getElementById(id);
    get('seek').value = '0'; get('seek').dispatchEvent(new Event('input'));
    get('play').click();
    let smallest = 10, largest = 0, smallestIcon = 100, largestIcon = 0;
    for (let i = 0; i < 40; i++) {
      await new Promise(resolve => setTimeout(resolve, 25));
      const transform = getComputedStyle(document.querySelector('.cover-visual')).transform;
      const scale = transform === 'none' ? 1 : Number(transform.match(/matrix\\(([^,]+)/)[1]);
      smallest = Math.min(smallest, scale); largest = Math.max(largest, scale);
      const iconWidth = get('play-icon').getBoundingClientRect().width;
      smallestIcon = Math.min(smallestIcon, iconWidth); largestIcon = Math.max(largestIcon, iconWidth);
    }
    get('play').click();
    if (largest < 1.08 || largest - smallest < 0.06) throw new Error('Avatar does not physically scale with real audio: ' + JSON.stringify({smallest, largest}));
    if (largestIcon - smallestIcon > 0.1 || getComputedStyle(get('play')).transform !== 'none') throw new Error('Play button must stay still');
    console.log('Actual audio avatar scale:', smallest, largest);
    return { smallest, largest, iconWidthChange: largestIcon - smallestIcon };
  })()`);
  console.log('Avatar pulse without hovering:', avatarPulse);
  if (errors.length) throw new Error(JSON.stringify(errors));
  console.log('Reduced motion:', await win.webContents.executeJavaScript(`matchMedia('(prefers-reduced-motion: reduce)').matches`));
  await win.webContents.executeJavaScript(`(async () => {
    const get = id => document.getElementById(id);
    get('close-audio-settings').click(); await new Promise(resolve => setTimeout(resolve, 180));
    const bpmInput = get('segments').querySelector('.timing-bpm');
    if (bpmInput) { bpmInput.value = '95'; bpmInput.dispatchEvent(new Event('change')); }
    else {
      get('new-timing-ms').value = '0'; get('new-timing-bpm').value = '95';
      get('timing-form').dispatchEvent(new Event('submit', { cancelable: true }));
    }
    const OriginalWorker = window.Worker; window.analysisStarts = 0;
    window.Worker = class extends OriginalWorker { constructor(...args) { super(...args); window.analysisStarts++; } };
    const bytes = new Uint8Array(44 + 22000 * 2), view = new DataView(bytes.buffer);
    const str = (at, text) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
    str(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); str(8, 'WAVE'); str(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 22000, true); view.setUint32(28, 44000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, bytes.length - 44, true);
    for (const filename of ['recent-b.wav', 'recent-c.wav']) {
      const transfer = new DataTransfer(); transfer.items.add(new File([bytes], filename, { type: 'audio/wav' }));
      get('file').files = transfer.files; get('file').dispatchEvent(new Event('change'));
      for (let i = 0; i < 100 && get('choose').disabled; i++) await new Promise(resolve => setTimeout(resolve, 30));
      if (get('status').textContent !== filename) throw new Error('Recent test track failed');
    }
    const recent = [...get('recent-track-buttons').children];
    if (recent.length !== 3) throw new Error('Expected three recent tracks');
    get('open-recent').click();
    if (!get('recent-tracks').matches(':popover-open')) throw new Error('Recent tracks popup did not open');
    recent.find(button => button.textContent === 'tools-check.wav').click();
    if (get('recent-tracks').matches(':popover-open')) throw new Error('Recent tracks popup did not close after selection');
    if (window.analysisStarts !== 2 || get('main-bpm').textContent !== '95') throw new Error('Cached track was reanalysed or edits were lost');
    window.Worker = OriginalWorker;
  })()`);
  await new Promise(resolve => setTimeout(resolve, 200));
  writeFileSync(join(tmpdir(), 'tempomark-tools.png'), (await win.webContents.capturePage()).toPNG());
  for (const [code, title] of [['es', 'Ajustes'], ['pt-BR', 'Configurações'], ['it', 'Impostazioni'], ['ja', '設定']]) {
    await win.webContents.executeJavaScript(`document.getElementById('settings-language').value = ${JSON.stringify(code)}; document.getElementById('settings-language').dispatchEvent(new Event('change'));`);
    const loaded = new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    win.webContents.reload(); await loaded;
    const languageRestored = await win.webContents.executeJavaScript(`document.documentElement.lang === ${JSON.stringify(code)} && document.getElementById('settings-title').textContent === ${JSON.stringify(title)}`);
    if (!languageRestored) throw new Error('Language not restored: ' + code);
  }
  await win.webContents.executeJavaScript(`document.getElementById('open-settings').click()`);
  await new Promise(resolve => setTimeout(resolve, 200));
  writeFileSync(join(tmpdir(), 'tempomark-japanese.png'), (await win.webContents.capturePage()).toPNG());
  console.log(JSON.stringify({ result, restored, reset, screenshot: join(tmpdir(), 'tempomark-settings.png') }));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
