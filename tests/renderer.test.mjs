import { TapTempo } from '../dist/tap-tempo.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import { timingOffset, timingMoveBounds, moveTiming, setTimingBpm } from '../dist/timing.js';
import { createOsu } from '../dist/osu.js';
import { SongPlayer } from '../dist/player.js';
import { TimingHistory } from '../dist/history.js';
import { SessionCache } from '../dist/session-cache.js';
import { inspectGrid, correctOffsets } from '../dist/grid-check.js';
import { matchesKey, preferences, t, keyLabel } from '../dist/settings.js';

class Element {
  children = [];
  events = {};
  attributes = {};
  hidden = false;
  disabled = false;
  value = '';
  textContent = '';
  constructor(tag = '') { this.tag = tag; }
  get cells() { return this.children; }
  get valueAsNumber() { return Number(this.value); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(type, handler) { this.events[type] = handler; }
  setAttribute(key, value) { this.attributes[key] = value; }
  setCustomValidity(message) { this.validationMessage = message; }
  reportValidity() { return !this.validationMessage; }
  closest() { return this.tag === 'input' && !['range', 'checkbox'].includes(this.type) ? this : null; }
  showModal() { this.open = true; }
  close() { this.open = false; }
}

function renderer() {
  let now = 0;
  const windowEvents = {};
  const nodes = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  };
  class Player {
    load(audio, result, filename) { this.audio = audio; this.result = result; this.filename = filename; }
    refresh(result) { this.result = result; }
    jumpToTiming(seconds) { this.position = seconds; }
    getPosition() { return this.position ?? 0; }
    setMarkers(markers) { this.markers = markers; }
  }
  const context = vm.createContext({
    document: { getElementById: get, createElement: tag => new Element(tag),
      querySelector: () => [...nodes.values()].find(element => element.open) ?? null },
    window: { addEventListener(type, handler) { windowEvents[type] = handler; } },
    HTMLElement: Element, TimingHistory, SongPlayer: Player, timingOffset, timingMoveBounds, moveTiming, setTimingBpm,
    initSettings() {}, inspectGrid, correctOffsets, keyLabel, matchesKey, preferences, t, TapTempo, SessionCache, performance: { now: () => now },
    Intl, setTimeout, createOsu() {}, createIni() {},
  });
  const source = readFileSync(new URL('../dist/renderer.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replaceAll('import.meta.url', '"file:///renderer.js"');
  vm.runInContext(source + '\nglobalThis.fixture = { render, player, processFile, sessionTracks, activateTrack };', context);
  return { ...context.fixture, get, tick(ms) { now = ms; }, key(code, extra = {}) {
    const event = { code, ctrlKey: true, target: null, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {}, ...extra };
    windowEvents.keydown(event);
    return event;
  } };
}

test('cached tracks load without file reads or analysis and retain separate edits and undo history', async () => {
  const ui = renderer();
  const track = name => ({ filename: name, audio: {}, result: { duration: 10, mainBpm: 120,
    segments: [{ start: 0, end: 10, bpm: 120 }] }, metadata: { size: 100 }, history: new TimingHistory() });
  const a = track('a.wav'), b = track('b.wav');
  ui.sessionTracks.set(JSON.stringify(['a.wav', 100, 123]), a);
  ui.sessionTracks.set('b', b);
  await ui.processFile({ name: 'a.wav', size: 100, lastModified: 123,
    arrayBuffer() { throw Error('cached audio must not be read or decoded'); } });
  assert.equal(ui.player.audio, a.audio);
  const input = ui.get('segments').children[0].cells[2].children[0];
  input.value = '95'; input.events.change();
  ui.activateTrack(b);
  assert.equal(ui.get('main-bpm').textContent, '120');
  ui.activateTrack(a);
  assert.equal(ui.get('main-bpm').textContent, '95');
  ui.key('KeyZ');
  assert.equal(ui.get('main-bpm').textContent, '120');
  assert.equal(b.result.mainBpm, 120);
  assert.equal(ui.get('recent-track-buttons').children.length, 2);
});

test('Tap BPM displays hundredths and resets on track change', () => {
  const ui = renderer();
  ui.get('tap-bpm').events.click();
  ui.tick(500); ui.get('tap-bpm').events.click();
  assert.equal(ui.get('tap-result').textContent, '120.00 BPM');
  ui.render('song.wav', { duration: 10, mainBpm: 120, segments: [] });
  assert.equal(ui.get('tap-result').textContent, '— BPM');
});

test('deleting the last timing keeps the table and add control usable', () => {
  const ui = renderer();
  ui.render('song.wav', { duration: 10, mainBpm: 120, segments: [{ start: 0, end: 10, bpm: 120 }] });
  ui.get('segments').children[0].cells[4].children[1].events.click();
  assert.equal(ui.get('result').hidden, false);
  assert.equal(ui.get('section-count').textContent, '0 sections · 0 BPM changes');
  assert.equal(ui.get('export-osu').disabled, true);
  assert.match(ui.get('segments').children[0].cells[0].textContent, /Use \+/);
  ui.get('add-timing').events.click();
  assert.equal(ui.get('timing-dialog').open, true);
  ui.get('new-timing-ms').value = '1';
  ui.get('new-timing-bpm').value = '150';
  ui.get('timing-form').events.submit({ preventDefault() {} });
  assert.equal(ui.get('section-count').textContent, '1 sections · 0 BPM changes');
  assert.equal(ui.get('export-osu').disabled, false);
  assert.equal(ui.get('segments').children[0].cells[0].textContent, '0:00.001');
});

test('counts actual BPM changes and icon navigation uses the first beat offset', () => {
  const ui = renderer();
  ui.render('song.wav', { duration: 10, mainBpm: 120, segments: [
    { start: 0, end: 3, beatOffset: 0.007, bpm: 120 },
    { start: 3, end: 6, bpm: 120 }, { start: 6, end: 10, bpm: 150 },
  ] });
  assert.equal(ui.get('section-count').textContent, '3 sections · 1 BPM changes');
  const jump = ui.get('segments').children[0].cells[4].children[0];
  assert.match(jump.title, /0:00.007/);
  assert.match(jump.innerHTML, /<svg/);
  jump.events.click();
  assert.equal(ui.player.position, 0.007);
});

test('editing BPM updates the main tempo and rejects nonpositive values', () => {
  const ui = renderer();
  const result = { duration: 10, mainBpm: 120, segments: [{ start: 0, end: 10, bpm: 120 }] };
  ui.render('song.wav', result);
  let input = ui.get('segments').children[0].cells[2].children[0];
  input.value = '95.5';
  input.events.change();
  assert.equal(result.segments[0].bpm, 95.5);
  assert.equal(ui.get('main-bpm').textContent, '95.5');
  assert.equal(ui.player.result, result);
  input = ui.get('segments').children[0].cells[2].children[0];
  input.value = '-2';
  input.events.change();
  assert.equal(result.mainBpm, 95.5);
  assert.equal(input.value, '95.5');
  assert.match(input.validationMessage, /positive/);
});

test('BPM inputs and manual edits keep at most two decimal places', () => {
  const ui = renderer();
  const result = { duration: 10, mainBpm: 100.00333, segments: [{ start: 0, end: 10, bpm: 100.00333 }] };
  ui.render('song.wav', result);
  const input = ui.get('segments').children[0].cells[2].children[0];
  assert.equal(input.value, '100');
  input.value = '95.556';
  input.events.change();
  assert.equal(result.mainBpm, 95.56);
  assert.equal(ui.get('segments').children[0].cells[2].children[0].value, '95.56');
});

test('Ctrl+Z and Ctrl+Y restore BPM edits, moved timings and deleted last sections', () => {
  const ui = renderer();
  ui.render('song.wav', { duration: 10, mainBpm: 120,
    segments: [{ start: 0, end: 10, bpm: 120, beatOffset: 0.25 }] });
  let field = ui.get('segments').children[0].cells[2].children[0];
  field.value = '95'; field.events.change();
  field = ui.get('segments').children[0].cells[3].children[0];
  field.value = '1200'; field.events.change();
  ui.get('segments').children[0].cells[4].children[1].events.click();
  assert.equal(ui.player.result.segments.length, 0);
  assert.equal(ui.key('KeyZ').defaultPrevented, true);
  assert.equal(ui.player.result.segments[0].beatOffset, 1.2);
  assert.equal(ui.player.result.mainBpm, 95);
  assert.equal(ui.get('export-osu').disabled, false);
  ui.key('KeyZ');
  assert.equal(ui.player.result.segments[0].beatOffset, 0.25);
  ui.key('KeyZ');
  assert.equal(ui.player.result.mainBpm, 120);
  ui.key('KeyY');
  assert.equal(ui.player.result.mainBpm, 95);
  ui.key('KeyZ', { shiftKey: true });
  assert.equal(ui.player.result.segments[0].beatOffset, 1.2);
  assert.match(createOsu(ui.player.result, 'song.wav'), /1200,/);
});

test('undoing an added timing removes it and redo restores it', () => {
  const ui = renderer();
  ui.render('song.wav', { duration: 10, mainBpm: 120, segments: [{ start: 0, end: 10, bpm: 120 }] });
  ui.get('new-timing-ms').value = '5000';
  ui.get('new-timing-bpm').value = '150';
  ui.get('timing-form').events.submit({ preventDefault() {} });
  assert.equal(ui.player.result.segments.length, 2);
  ui.key('KeyZ');
  assert.equal(ui.player.result.segments.length, 1);
  assert.equal(ui.player.result.segments[0].end, 10);
  ui.key('KeyY');
  assert.equal(ui.player.result.segments[1].start, 5);
});

test('undo leaves text entry and dialogs alone, and resets on another song', () => {
  const ui = renderer();
  const result = { duration: 10, mainBpm: 120, segments: [{ start: 0, end: 10, bpm: 120 }] };
  ui.render('song.wav', result);
  setTimingBpm(result, 0, 95);
  ui.player.onTimingChange(result);
  const field = ui.get('segments').children[0].cells[2].children[0];
  assert.equal(ui.key('KeyZ', { target: field }).defaultPrevented, undefined);
  assert.equal(ui.get('main-bpm').textContent, '95');
  ui.get('timing-dialog').showModal();
  assert.equal(ui.key('KeyZ').defaultPrevented, undefined);
  ui.get('timing-dialog').close();
  ui.render('another.wav', { duration: 12, mainBpm: 140, segments: [{ start: 0, end: 12, bpm: 140 }] });
  assert.equal(ui.key('KeyZ').defaultPrevented, undefined);
  assert.equal(ui.key('KeyY').defaultPrevented, undefined);
  assert.equal(ui.get('main-bpm').textContent, '140');
});

test('manual timing changes update adjacent boundaries and exported BPM and offsets', () => {
  const result = { duration: 10, mainBpm: 120, segments: [
    { start: 0, end: 4, bpm: 120, beatOffset: 0.5 }, { start: 4, end: 10, bpm: 150 },
  ] };
  assert.equal(moveTiming(result, 1, 0.4), false);
  assert.equal(moveTiming(result, 1, 10), false);
  assert.equal(moveTiming(result, 1, 5.1234), true);
  assert.equal(result.segments[0].end, 5.123);
  assert.equal(result.segments[1].start, 5.123);
  assert.equal(setTimingBpm(result, 1, 95), true);
  const lines = createOsu(result, 'song.wav').split('[TimingPoints]\r\n')[1].split('\r\n');
  assert.equal(lines[1].split(',')[0], '5123');
  assert.ok(Math.abs(60000 / Number(lines[1].split(',')[1]) - 95) < 1e-8);
});

function dragPlayer() {
  const handlers = {};
  let capture;
  const seek = { style: {}, addEventListener(type, handler) { handlers[type] = handler; },
    getBoundingClientRect: () => ({ left: 0, width: 1000 }),
    setPointerCapture(id) { capture = id; }, hasPointerCapture: id => capture === id,
    releasePointerCapture() { capture = undefined; } };
  const state = { seek, dragEnabled: true, buffer: { duration: 10 }, zoom: 1, viewStart: 0, followPlayback: true,
    analysis: { duration: 10, mainBpm: 120, segments: [
      { start: 0, end: 4, bpm: 120, beatOffset: 0.7 }, { start: 4, end: 10, bpm: 150 },
    ] }, current: () => 0, draw() {}, update() {}, resetClicks() {},
    onTimingChange() { this.changes = (this.changes ?? 0) + 1; } };
  SongPlayer.prototype.bindTimingDrag.call(state);
  const pointer = clientX => ({ clientX, pointerId: 1, button: 0, preventDefault() {}, stopImmediatePropagation() {} });
  return { state, handlers, pointer };
}

test('locked markers allow seeking without changing the offset', () => {
  const { state, handlers, pointer } = dragPlayer();
  state.dragEnabled = false;
  handlers.pointerdown(pointer(70));
  handlers.pointermove(pointer(150));
  handlers.pointerup(pointer(150));
  assert.equal(state.draggingTiming, undefined);
  assert.equal(state.analysis.segments[0].beatOffset, 0.7);
  assert.equal(state.changes, undefined);
  assert.equal(state.seek.style.cursor, 'pointer');
});

test('dragging a marker previews then commits a bounded millisecond timing', () => {
  const { state, handlers, pointer } = dragPlayer();
  handlers.pointerdown(pointer(70));
  handlers.pointermove(pointer(1000));
  assert.equal(state.analysis.segments[0].beatOffset, 0.7);
  assert.equal(state.draggingTiming.preview, 3.999);
  handlers.pointerup(pointer(1000));
  assert.equal(state.analysis.segments[0].beatOffset, 3.999);
  assert.equal(state.changes, 1);
  assert.equal(state.followPlayback, true);
});

test('cancelling a marker drag leaves the original timing intact', () => {
  const { state, handlers, pointer } = dragPlayer();
  handlers.pointerdown(pointer(70));
  handlers.pointermove(pointer(120));
  handlers.pointercancel(pointer(120));
  assert.equal(state.analysis.segments[0].start, 0);
  assert.equal(state.analysis.segments[0].beatOffset, 0.7);
  assert.equal(state.changes, undefined);
  assert.equal(state.draggingTiming, undefined);
});

test('waveform includes the first timing and draws it above the playhead', () => {
  const strokes = [];
  let path = [];
  const ctx = {
    setTransform() {}, clearRect() {}, fillRect() {}, fillText() {}, createLinearGradient() { return { addColorStop() {} }; },
    beginPath() { path = []; }, moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    stroke() { strokes.push({ color: this.strokeStyle, path }); }, closePath() {}, fill() {}, roundRect() {},
  };
  const canvas = { clientWidth: 1000, clientHeight: 38, getContext() { return ctx; } };
  const nodes = new Map([['wave', canvas]]);
  const beforeDocument = globalThis.document;
  const beforeWindow = globalThis.window;
  globalThis.document = { getElementById(id) { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); } };
  globalThis.window = { devicePixelRatio: 1 };
  try {
    const state = { format: SongPlayer.prototype.format, buffer: { duration: 10 }, zoom: 1, viewStart: 0, waveform: [], analysis: {
      segments: [{ start: 0, end: 3, bpm: 120, beatOffset: 0.007 }, { start: 3, end: 10, bpm: 150 }],
    } };
    SongPlayer.prototype.draw.call(state, 0);
    assert.ok(!strokes.some(s => s.color === '#afb5c2'));
    assert.equal(strokes.filter(s => s.color === '#ef5862').length, 2);
    state.gridVisible = true;
    strokes.length = 0;
    SongPlayer.prototype.draw.call(state, 0);
    const grid = strokes.filter(s => s.color === '#afb5c2').map(s => s.path[0][0]);
    assert.ok(grid.some(x => Math.abs(x - 50.7) <= 0.51) && grid.some(x => Math.abs(x - 340) <= 0.51), 'grid follows both tempo anchors');
    assert.ok(!grid.includes(300.5 + 50), 'old beat period ends at the next marker');
    assert.deepEqual(strokes.filter(s => s.color === '#ef5862').map(s => s.path[0][0]), [0.7, 300]);
    assert.equal(strokes.at(-1).color, '#ef5862');
    for (const division of [2,3,4,8]) {
      state.division = division;
      strokes.length = 0;
      SongPlayer.prototype.draw.call(state, 0);
      assert.equal(strokes.filter(s => s.color === '#afb5c2' && s.path[0][0] < 50).length, division);
    }
    state.analysis.segments[0].beatOffset = 0;
    strokes.length = 0;
    SongPlayer.prototype.draw.call(state, 0);
    assert.equal(strokes.find(s => s.color === '#ef5862').path[0][0], 0.5);
  } finally {
    globalThis.document = beforeDocument;
    globalThis.window = beforeWindow;
  }
});

test('jumping to a timing reveals it when the waveform is zoomed and scrolled', () => {
  const state = { buffer: { duration: 100 }, zoom: 10, viewStart: 80, followPlayback: false,
    jump(seconds) { this.position = seconds; } };
  SongPlayer.prototype.jumpToTiming.call(state, 1.007);
  assert.equal(state.position, 1.007);
  assert.equal(state.viewStart, 0);
  assert.equal(state.followPlayback, true);
  SongPlayer.prototype.jumpToTiming.call(state, 50);
  assert.equal(state.viewStart, 48);
});

test('playback clock follows speed and changing speed preserves song position', () => {
  const state = { playing: true, context: { currentTime: 20 }, origin: 10, playbackRate: 1.5,
    pause() { this.position = SongPlayer.prototype.current.call(this); this.playing = false; },
    toggle() { this.resumed = true; }, update() {} };
  assert.equal(SongPlayer.prototype.current.call(state), 15);
  SongPlayer.prototype.setPlaybackRate.call(state, 0.5);
  assert.equal(state.position, 15);
  assert.equal(state.playbackRate, 0.5);
  assert.equal(state.resumed, true);
});

test('moment repeat captures the playhead once and can be disabled at zero', () => {
  const state = { buffer: { duration: 10 }, current: () => 0,
    updateRestartControl() {}, update() {} };
  SongPlayer.prototype.toggleRestartMoment.call(state);
  assert.equal(state.restartPosition, 0);
  state.current = () => 4;
  SongPlayer.prototype.toggleRestartMoment.call(state);
  assert.equal(state.restartPosition, undefined);
  SongPlayer.prototype.toggleRestartMoment.call(state);
  assert.equal(state.restartPosition, 4);
});

test('Space alternates playing from the repeat point and stopping back at it', () => {
  const state = { buffer: { duration: 10 }, restartPosition: 2.125, playing: false,
    playbackRate: 1.5, position: 2.125,
    pause() { this.playing = false; },
    toggle() { this.playing = !this.playing; }, update() {} };
  for (let attempt = 0; attempt < 3; attempt++) {
    SongPlayer.prototype.spaceAction.call(state);
    assert.equal(state.position, 2.125);
    assert.equal(state.playing, true);
    assert.equal(state.playbackRate, 1.5);
    state.position = 8;
    SongPlayer.prototype.spaceAction.call(state);
    assert.equal(state.position, 2.125);
    assert.equal(state.playing, false);
  }
  state.restartPosition = undefined;
  state.position = 8;
  SongPlayer.prototype.spaceAction.call(state);
  assert.equal(state.playing, true);
  assert.equal(state.restartPosition, undefined);
  assert.equal(state.position, 8);
});

test('Space works after focusing the waveform or player controls, but not a text field', () => {
  const beforeDocument = globalThis.document, beforeHTMLElement = globalThis.HTMLElement;
  class FocusedControl {
    constructor(kind) { this.kind = kind; }
    closest(selector) {
      if (selector.startsWith('input:not')) return this.kind === 'text' ? this : null;
      if (selector === '#player') return this.kind === 'play' ? this : null;
      return this.kind === 'play' ? this : null;
    }
  }
  globalThis.HTMLElement = FocusedControl;
  globalThis.document = { querySelector: () => null };
  try {
    let calls = 0;
    const state = { buffer: {}, spaceAction() { calls++; } };
    for (const kind of ['waveform', 'play', 'text']) {
      const event = { code: 'Space', target: new FocusedControl(kind),
        preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {} };
      SongPlayer.prototype.handleSpaceKey.call(state, event);
      assert.equal(Boolean(event.defaultPrevented), kind !== 'text');
    }
    assert.equal(calls, 2);
    SongPlayer.prototype.handleSpaceKey.call(state, { code: 'Space', repeat: true, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(calls, 2);
  } finally {
    globalThis.document = beforeDocument;
    globalThis.HTMLElement = beforeHTMLElement;
  }
});

test('R toggles the saved repeat point without playing or seeking', () => {
  const beforeDocument = globalThis.document;
  const beforeHTMLElement = globalThis.HTMLElement;
  globalThis.HTMLElement = Element;
  globalThis.document = { querySelector: () => null };
  try {
    const state = { buffer: { duration: 10 }, position: 7, playing: false,
      current() { return this.position; }, updateRestartControl() {}, update() {},
      toggleRestartMoment() { SongPlayer.prototype.toggleRestartMoment.call(this); } };
    const event = () => ({ code: 'KeyR', preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {} });
    SongPlayer.prototype.handleSpaceKey.call(state, event());
    assert.equal(state.playing, false);
    assert.equal(state.position, 7);
    assert.equal(state.restartPosition, 7);
    SongPlayer.prototype.handleSpaceKey.call(state, event());
    assert.equal(state.playing, false);
    assert.equal(state.position, 7);
    assert.equal(state.restartPosition, undefined);
  } finally { globalThis.document = beforeDocument; globalThis.HTMLElement = beforeHTMLElement; }
});

test('changing metronome volume preserves queued beats and playback position', () => {
  const changes = [];
  const scheduled = new Set([{ stop() { throw Error('scheduled beat must not stop'); } }]);
  const state = { clickGain: { gain: { setTargetAtTime(...args) { changes.push(args); } } },
    context: { currentTime: 12 }, clicks: scheduled, scheduledUntil: 4.25, position: 4,
    resetClicks() { throw Error('must not reset metronome'); } };
  for (const value of [0, 0.5, 1]) SongPlayer.prototype.setMetronomeVolume.call(state, value);
  assert.deepEqual(changes.map(change => change[0]), [0, 0.25, 1]);
  assert.equal(state.clicks, scheduled);
  assert.equal(state.clicks.size, 1);
  assert.equal(state.scheduledUntil, 4.25);
  assert.equal(state.position, 4);
});

test('metronome scheduling maps track beats to the accelerated audio clock', () => {
  const clicks = [];
  const state = { current: () => 1.4, buffer: { duration: 10 }, context: { currentTime: 10.7 },
    playbackRate: 2, origin: 10, scheduledUntil: 1.4, playing: true, metronome: true, division: 1,
    analysis: { segments: [{ start: 0, end: 10, bpm: 120 }] }, zoom: 1,
    followPlayback: false, viewStart: 0, seek: {}, clock: {},
    format: () => '', draw() {}, click: (at, accent) => clicks.push([at, accent]),
  };
  SongPlayer.prototype.update.call(state);
  assert.equal(clicks.length, 1);
  assert.ok(Math.abs(clicks[0][0] - 10.765) < 1e-8);
});

test('avatar container pulse follows bass loudness, stays bounded and settles on pause', () => {
  const beforeDocument = globalThis.document;
  globalThis.document = { hidden: false };
  let volume = 0.02, scale = 1;
    const state = { playing: true, reduceMotion: { matches: false }, pulseLevel: 0, current: () => 0,
    context: { sampleRate: 48000 }, bassSpectrum: new Float32Array(1024),
    pulseAnalyser: { fftSize: 2048, getFloatFrequencyData(data) { data.fill(-Infinity); data[4] = volume > 0 ? 20 * Math.log10(volume) : -Infinity; } },
    play: { style: { setProperty(key, value) { if (key === '--avatar-scale') scale = Number(value); } } } };
  try {
    for (let i = 0; i < 5; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    const quiet = scale;
    volume = 0.5;
    for (let i = 0; i < 5; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.ok(scale > quiet && scale <= 1.24);
    state.playing = false;
    for (let i = 0; i < 25; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.equal(scale, 1);
    state.playing = true; state.reduceMotion.matches = true;
    SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.equal(scale, 1);
  } finally { globalThis.document = beforeDocument; }
});

test('avatar smoothly follows real bass levels without artificial jumps on steady sound', () => {
  const beforeDocument = globalThis.document;
  globalThis.document = { hidden: false };
  let volume = 0, scale = 1;
  const state = { playing: true, reduceMotion: { matches: false }, pulseLevel: 0,
    context: { sampleRate: 48000 }, bassSpectrum: new Float32Array(1024), pulseAnalyser: { fftSize: 2048, getFloatFrequencyData(data) { data.fill(-Infinity); data[4] = volume > 0 ? 20 * Math.log10(volume) : -Infinity; } },
    play: { style: { setProperty(key, value) { if (key === '--avatar-scale') scale = Number(value); } } } };
  try {
    SongPlayer.prototype.drawAvatarPulse.call(state); assert.equal(scale, 1);
    volume = 0.15; SongPlayer.prototype.drawAvatarPulse.call(state); const first = scale;
    assert.ok(first > 1.2 && first <= 1.24, 'bass hit must react on the first frame');
    for (let i = 0; i < 20; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    const steady = scale;
    for (let i = 0; i < 20; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.ok(Math.abs(scale - steady) < 0.001, 'steady sound must not produce invented pulses');
    volume = 0;
    SongPlayer.prototype.drawAvatarPulse.call(state); assert.ok(scale > 1 && scale < steady);
    for (let i = 0; i < 30; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.equal(scale, 1);
  } finally { globalThis.document = beforeDocument; }
});

test('bass hits drive the avatar while louder treble does not trigger it', () => {
  const beforeDocument = globalThis.document;
  globalThis.document = { hidden: false };
  let bass = false, scale = 1;
  const state = { playing: true, reduceMotion: { matches: false }, pulseLevel: 0,
    context: { sampleRate: 48000 }, bassSpectrum: new Float32Array(1024),
    pulseAnalyser: { fftSize: 2048, getFloatFrequencyData(data) { data.fill(-Infinity); data[85] = -6; if (bass) data[4] = -24; } },
    play: { style: { setProperty(key, value) { if (key === '--avatar-scale') scale = Number(value); } } } };
  try {
    for (let i = 0; i < 10; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.equal(scale, 1);
    bass = true; SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.ok(scale > 1.08);
    bass = false;
    for (let i = 0; i < 25; i++) SongPlayer.prototype.drawAvatarPulse.call(state);
    assert.equal(scale, 1);
  } finally { globalThis.document = beforeDocument; }
});

test('the visualizer responds to music and fades to silence on pause', () => {
  const bars = [];
  const ctx = { setTransform() {}, clearRect() { bars.length = 0; },
    fillRect(x, y, width, height) { bars.push({ x, y, width, height, opacity: this.globalAlpha }); } };
  const canvas = { clientWidth: 1000, clientHeight: 700, getContext: () => ctx };
  const beforeDocument = globalThis.document, beforeWindow = globalThis.window;
  let anchorTop = 220;
  const anchor = { getBoundingClientRect: () => ({ top: anchorTop, height: 48, left: 400, width: 120 }) };
  globalThis.document = { hidden: false, getElementById: id => id === 'main-bpm' ? anchor : canvas };
  globalThis.window = { devicePixelRatio: 1 };
  try {
    const state = { playing: true, reduceMotion: { matches: false }, context: { sampleRate: 22000 },
      panel: { getBoundingClientRect: () => ({ top: 500 }) },
      analyser: { fftSize: 2048, getByteFrequencyData(data) { data.fill(220); } },
      spectrum: new Uint8Array(1024), visualLevels: new Float32Array(64) };
    SongPlayer.prototype.drawVisualizer.call(state);
    assert.equal(bars.length, 64);
    assert.ok(bars.every(bar => bar.height > 0 && bar.height <= 280 && bar.opacity <= 0.24));
    assert.ok(bars.every(bar => Math.abs(bar.y + bar.height / 2 - 244) < 1e-6), 'spectrum must be centered on the main BPM');
    const left = bars[0].x, right = bars.at(-1).x + bars.at(-1).width;
    assert.ok(Math.abs((left + right) / 2 - 460) < 1e-6);
    anchorTop = 80;
    SongPlayer.prototype.drawVisualizer.call(state);
    assert.ok(bars.every(bar => Math.abs(bar.y + bar.height / 2 - 104) < 1e-6), 'spectrum must follow the BPM when scrolling');
    const peak = state.visualLevels[0];
    state.playing = false;
    SongPlayer.prototype.drawVisualizer.call(state);
    assert.ok(state.visualLevels[0] < peak);
    for (let i = 0; i < 45; i++) SongPlayer.prototype.drawVisualizer.call(state);
    assert.equal(bars.length, 0);
  } finally {
    globalThis.document = beforeDocument;
    globalThis.window = beforeWindow;
  }
});


test('offset buttons and undo recalculate the displayed deviation', () => {
  const ui = renderer();
  const result = {duration:10, mainBpm:120, segments:[{start:0,end:10,beatOffset:.04,bpm:120}]};
  const events = Array.from({length:20},(_,i)=>({ms:500*i+10,strength:1}));
  ui.activateTrack({ filename:'offset.wav', audio:{}, result, events, metadata:{size:2}, history:new TimingHistory() });
  const button = () => ui.get('segments').children[0].cells[5].children[0];
  assert.ok(button().textContent.includes('30'));
  button().events.click();
  assert.equal(ui.get('auto-offset').disabled,true);
  assert.equal(ui.get('segments').children[0].cells[3].children[0].value,'10');
  ui.key('KeyZ');
  assert.equal(ui.get('auto-offset').disabled,false);
  ui.get('auto-offset').onclick();
  assert.equal(ui.get('segments').children[0].cells[3].children[0].value,'10');
});
