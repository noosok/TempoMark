import { TapTempo } from './tap-tempo.js';
import { timingOffset, timingMoveBounds, moveTiming, setTimingBpm } from './timing.js';
import { SongPlayer } from './player.js';
import { createOsu, createIni } from './osu.js';
import { createRhm } from './rhm.js';
import { TimingHistory } from './history.js';
import { SessionCache } from './session-cache.js';
import type { Attack } from './pulse-check.js';
import { inspectGrid, correctOffsets } from './grid-check.js';
import { initSettings, matchesKey, preferences, t, keyLabel } from './settings.js';
import type { Analysis } from './analyzer.js';

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const exportIni = element<HTMLButtonElement>('export-ini');
const exportOsu = element<HTMLButtonElement>('export-osu');
const exportRhm = element<HTMLButtonElement>('export-rhm');
let exportingRhm = false;
let exportResult: Analysis | undefined;
let audioFilename = '';
let history = new TimingHistory();
type CachedTrack = { events?: Attack[]; signal?: Float32Array; filename: string; file: File; audio: AudioBuffer; result: Analysis; history: TimingHistory;
  metadata: { path?: string; cover?: string; size: number } };
const sessionTracks = new SessionCache<CachedTrack>();
let activeTrack: CachedTrack | undefined;

function renderRecentTracks(): void {
  const container = element('recent-tracks');
  const buttons = element('recent-track-buttons');
  buttons.replaceChildren();
  const tracks = sessionTracks.entries();
  container.hidden = tracks.length === 0;
  element<HTMLButtonElement>('open-recent').disabled = tracks.length === 0 || choose.disabled;
  for (const [key, track] of tracks) {
    const button = document.createElement('button'); button.type = 'button';
    button.textContent = track.filename; button.title = track.metadata.path || track.filename;
    button.setAttribute('aria-pressed', String(track === activeTrack));
    button.disabled = choose.disabled || track === activeTrack;
    button.addEventListener('click', () => {
      if (choose.disabled) return;
      const cached = sessionTracks.get(key);
      if (cached) { activateTrack(cached); container.hidePopover?.(); }
    });
    buttons.append(button);
  }
}

function activateTrack(track: CachedTrack): void {
  activeTrack = track; history = track.history; audioFilename = track.filename;
  resetSongTools();
  player.load(track.audio, track.result, track.filename, track.metadata);
  element('loading').hidden = true; status.hidden = false;
  render(track.filename, track.result);
  renderRecentTracks();
}

const tapTempo = new TapTempo();
element('tap-bpm').addEventListener('click', () => {
  const bpm = tapTempo.tap(performance.now());
  element('tap-result').textContent = bpm === undefined ? '— BPM' : bpm.toFixed(2) + ' BPM';
});

function resetSongTools(): void {
  tapTempo.reset();
  element('tap-result').textContent = '— BPM';
}

function updateExportButtons(): void {
  exportOsu.disabled = !exportResult?.segments.length;
  exportIni.disabled = !exportResult?.segments.length;
  exportRhm.disabled = exportingRhm || !exportResult?.segments.length || !activeTrack?.file || choose.disabled;
}

function downloadTimings(format: 'osu' | 'ini'): void {
  if (!exportResult?.segments.length) return;
  const text = format === 'osu' ? createOsu(exportResult, audioFilename) : createIni(exportResult, audioFilename);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = audioFilename.replace(/\.[^.]+$/, '') + '.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

exportOsu.addEventListener('click', () => downloadTimings('osu'));
exportIni.addEventListener('click', () => downloadTimings('ini'));
exportRhm.addEventListener('click', () => { void downloadRhm(); });

async function downloadRhm(): Promise<void> {
  if (exportingRhm || !exportResult?.segments.length || !activeTrack?.file || choose.disabled) return;
  const track = activeTrack;
  const result = structuredClone(exportResult);
  exportingRhm = true;
  updateExportButtons();
  try {
    const archive = createRhm(result, track.filename, new Uint8Array(await track.file.arrayBuffer()), track.metadata.cover);
    const url = URL.createObjectURL(new Blob([new Uint8Array(archive)], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = track.filename.replace(/\.[^.]+$/, '') + '.rhm';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    exportingRhm = false;
    updateExportButtons();
  }
}

element<HTMLButtonElement>('add-timing').addEventListener('click', () => {
  if (!exportResult) return;
  element<HTMLInputElement>('new-timing-ms').value = '';
  element<HTMLInputElement>('new-timing-bpm').value = String(Number((exportResult.mainBpm ?? 120).toFixed(2)));
  element<HTMLDialogElement>('timing-dialog').showModal();
});
element('cancel-timing').addEventListener('click', () => element<HTMLDialogElement>('timing-dialog').close());
element('timing-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!exportResult) return;
  const startText = element<HTMLInputElement>('new-timing-ms').value;
  const bpmText = element<HTMLInputElement>('new-timing-bpm').value;
  const start = Number(startText) / 1000;
  const bpm = Math.round(Number(bpmText) * 100) / 100;
  if (!startText.trim() || !bpmText.trim() || !Number.isFinite(start)
    || !Number.isFinite(bpm) || start < 0 || start >= exportResult.duration || bpm <= 0) {
    status.textContent = t('Enter a valid position within the song and a positive BPM.');
    return;
  }
  if (exportResult.segments.some(segment => Math.abs(segment.start - start) < 0.000001)) {
    status.textContent = t('A timing already exists at this position.');
    return;
  }
  const segments = [...exportResult.segments, { start, end: exportResult.duration, bpm, beatOffset: start }]
    .sort((a, b) => a.start - b.start)
    .map((segment, index, all) => ({ ...segment, end: all[index + 1]?.start ?? exportResult!.duration }));
  const longest = segments.reduce((best, segment) => segment.end - segment.start > best.end - best.start ? segment : best);
  const updated = { ...exportResult, segments, mainBpm: longest.bpm };
  player.refresh(updated);
  render(audioFilename, updated);
  element<HTMLDialogElement>('timing-dialog').close();
});


const input = element<HTMLInputElement>('file');
const choose = element<HTMLButtonElement>('choose');

const dropArea = element('drop-area');
const status = element('status');
const resultPanel = element('result');
const rows = element('segments');
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const player = new SongPlayer();
player.onTimingChange = result => render(audioFilename, result);
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing
    || !exportResult || player.isDraggingTiming || document.querySelector('dialog[open]')) return;
  const undo = matchesKey('undo', event);
  const redo = matchesKey('redo', event);
  if (!undo && !redo) return;
  const target = event.target;
  if (target instanceof HTMLElement && target.closest(
    'input:not([type="range"]):not([type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
  )) return;
  const restored = undo ? history.undo() : history.redo();
  if (!restored) return;
  event.preventDefault();
  player.refresh(restored);
  render(audioFilename, restored);
});
initSettings(() => {
  player.updateLanguage();
  if (exportResult) render(audioFilename, exportResult);
  renderRecentTracks();
});
if (typeof ResizeObserver !== 'undefined') {
  const panel = element('player');
  new ResizeObserver(() => {
    const clearance = Math.ceil(panel.getBoundingClientRect().height) + 24;
    document.documentElement.style.setProperty('--player-clearance', clearance + 'px');
  }).observe(panel);
}


choose.addEventListener('click', () => input.click());
input.addEventListener('change', () => {
  const file = input.files?.[0];
  input.value = '';
  if (file) void processFile(file);
});

window.addEventListener('dragover', event => event.preventDefault());
window.addEventListener('drop', event => event.preventDefault());
dropArea.addEventListener('dragover', () => dropArea.classList.add('dragging'));
dropArea.addEventListener('dragleave', event => {
  if (!dropArea.contains(event.relatedTarget as Node | null)) dropArea.classList.remove('dragging');
});
dropArea.addEventListener('drop', event => {
  event.preventDefault();
  dropArea.classList.remove('dragging');
  if (choose.disabled) return;
  const files = event.dataTransfer?.files;
  if (files?.length === 1) void processFile(files[0]);
  else status.textContent = t('Drop one audio file.');
});

async function processFile(file: File): Promise<void> {
  if (choose.disabled) return;
  const key = JSON.stringify([file.name, file.size, file.lastModified]);
  const cached = sessionTracks.get(key);
  if (cached) { activateTrack(cached); return; }
  activeTrack = undefined;
  resetSongTools();
  player.clear();
  element('loading').hidden = false;
  exportOsu.disabled = true;
  exportIni.disabled = true;
  exportRhm.disabled = true;
  exportResult = undefined;
  history = new TimingHistory();

  choose.disabled = true;
  renderRecentTracks();

  resultPanel.hidden = true;
  element('loading-text').textContent = t('Analyzing ') + file.name + '…';
  status.textContent = '';
  status.hidden = true;
  let worker: Worker | undefined;
  try {
    const context = new OfflineAudioContext(1, 1, 22000);
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    const samples = new Float32Array(audio.length);
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const source = audio.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] += source[i] / audio.numberOfChannels;
    }
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const analyzer = worker;
    const { result, events, signal } = await new Promise<{ result: Analysis; events: Attack[]; signal: Float32Array }>((resolve, reject) => {
      analyzer.onmessage = ({ data }) => data.result ? resolve(data) : reject(new Error(data.error));
      analyzer.onerror = event => reject(new Error(event.message || 'Could not start analysis'));
      analyzer.postMessage({ samples, sampleRate: audio.sampleRate, fastGrid: 'auto' }, [samples.buffer]);
    });
    const bridge = (window as unknown as { songMetadata?: { read(file: File): Promise<{ path?: string; cover?: string }> } }).songMetadata;
    const metadata = await bridge?.read(file).catch(() => undefined);
    const track: CachedTrack = { filename: file.name, file, audio, result, events, signal, history, metadata: { ...metadata, size: file.size } };
    sessionTracks.set(key, track);
    activateTrack(track);
  } catch (error) {
    status.textContent = t('Could not process ') + file.name + '. ' + (error instanceof Error ? error.message : '');
  } finally {
    element('loading').hidden = true;
    status.hidden = false;
    worker?.terminate();
    choose.disabled = false;
    updateExportButtons();
    renderRecentTracks();

  }
}

function timestamp(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  return Math.floor(ms / 60000) + ':' + (ms % 60000 / 1000).toFixed(3).padStart(6, '0');
}

function render(filename: string, result: Analysis): void {
  if (filename !== audioFilename) { history.reset(); resetSongTools(); }
  history.record(result);
  exportResult = result;
  if (activeTrack?.filename === filename) activeTrack.result = result;
  audioFilename = filename;
  exportOsu.disabled = !result.segments.length;
  exportIni.disabled = !result.segments.length;
  exportRhm.disabled = exportingRhm || !result.segments.length || !activeTrack?.file || choose.disabled;
  status.textContent = filename;
  element('main-bpm').textContent = result.mainBpm === null ? '—' : number.format(result.mainBpm);
  const changes = result.segments.filter((segment, index, all) => index > 0
    && Math.abs(segment.bpm - all[index - 1].bpm) > 0.000001).length;
  element('section-count').textContent = `${result.segments.length} ${t('sections')} · ${changes} ${t('BPM changes')}`;
  const checks = inspectGrid(result, activeTrack?.events ?? [], activeTrack?.signal);
  const colors = checks.map(c => c.error === undefined ? '#9299a8' :
    c.error <= 8 ? '#67dbb1' : c.error <= 20 ? '#f4c368' : '#ff858b');
  player.gridColors = colors;
  const auto = element<HTMLButtonElement>('auto-offset');
  const count = checks.filter(c => c.shift !== undefined).length;
  auto.disabled = count === 0;
  auto.title = count ? t('Auto offset') + ' · ' + count : t('No reliable corrections');
  auto.textContent = t('Auto offset') + (count ? ' · ' + count : '');
  const apply = (index?: number) => {
    if (result !== exportResult || !correctOffsets(result, checks, index)) return;
    player.refresh(result);
    render(filename, result);
    element('offset-feedback').textContent = t('Offsets updated') + ' · ' + t('Undo') + ' ' + keyLabel('undo');
  };
  element('offset-feedback').textContent = '';
  auto.onclick = () => apply();
  rows.replaceChildren();
  if (!result.segments.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 6;
    cell.className = 'empty-sections';
    cell.textContent = t('No tempo sections. Use + to add one.');
    row.append(cell);
    rows.append(row);
  }
  for (const [index, segment] of result.segments.entries()) {
    const row = document.createElement('tr');
    for (const value of [timestamp(timingOffset(segment, index)), timestamp(segment.end), number.format(segment.bpm), String(Math.round(segment.start * 1000))]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const bpm = document.createElement('input');
    bpm.type = 'number';
    bpm.min = '0.01';
    bpm.step = '0.01';
    bpm.className = 'timing-bpm';
    bpm.value = String(Number(segment.bpm.toFixed(2)));
    bpm.title = t('Edit section BPM');
    bpm.setAttribute('aria-label', t('Section') + ' ' + (index + 1) + ' BPM');
    bpm.addEventListener('input', () => bpm.setCustomValidity(''));
    bpm.addEventListener('change', () => {
      if (!setTimingBpm(result, index, bpm.valueAsNumber)) {
        bpm.setCustomValidity(t('Enter a positive BPM.'));
        bpm.reportValidity();
        bpm.value = String(Number(segment.bpm.toFixed(2)));
        return;
      }
      bpm.setCustomValidity('');
      player.refresh(result);
      render(filename, result);
    });
    row.cells[2].replaceChildren(bpm);
    const milliseconds = document.createElement('input');
    milliseconds.type = 'number';
    milliseconds.step = '1';
    milliseconds.value = String(Math.round((timingOffset(segment, index)) * 1000));
    milliseconds.setAttribute('aria-label', t('Section start') + ' ' + (index + 1) + ' ' + t('in milliseconds'));
    milliseconds.addEventListener('change', () => {
      const seconds = milliseconds.valueAsNumber / 1000;
      if (!moveTiming(result, index, seconds)) {
        milliseconds.setCustomValidity(t('Time must be between adjacent markers.'));
        milliseconds.reportValidity();
        milliseconds.value = String(Math.round((timingOffset(segment, index)) * 1000));
        return;
      }
      milliseconds.setCustomValidity('');
      player.refresh(result);
      render(filename, result);
    });
    milliseconds.addEventListener('input', () => milliseconds.setCustomValidity(''));
    milliseconds.addEventListener('wheel', event => {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const value = milliseconds.valueAsNumber;
      if (!Number.isFinite(value)) return;
      const nextValue = value + (event.deltaY < 0 ? 1 : -1);
      const [minimum, maximum] = timingMoveBounds(result, index);
      if (nextValue < minimum * 1000 || nextValue > maximum * 1000) return;
      milliseconds.value = String(nextValue);
      milliseconds.dispatchEvent(new Event('change'));
    }, { passive: false });

    row.cells[3].replaceChildren(milliseconds);
    const actions = document.createElement('td');
    const remove = document.createElement('button');
    remove.type = 'button';
    // Tabler Icons, MIT license.
    remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>';
    remove.title = t('Delete tempo section');
    remove.setAttribute('aria-label', t('Delete timing at') + ' ' + timestamp(segment.start));

    remove.addEventListener('click', () => {
      const segments = result.segments.filter((_, timingIndex) => timingIndex !== index);
      const previous = segments[index - 1];
      if (previous) previous.end = segments[index]?.start ?? result.duration;
      const longest = segments.slice().sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
      const updated: Analysis = { ...result, segments, mainBpm: longest?.bpm ?? null };
      player.refresh(updated);
      render(filename, updated);
    });
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5v14l12-7L4 5M20 5v14"/></svg>';
    jump.title = t('Go to section start') + ' (' + timestamp(timingOffset(segment, index)) + ')';
    jump.setAttribute('aria-label', jump.title);
    jump.addEventListener('click', () => player.jumpToTiming(timingOffset(segment, index)));
    actions.className = 'timing-actions';
    actions.append(jump, remove);
    row.append(actions);
    const check = checks[index];
    const cell = document.createElement('td');
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'grid-error ' + (check.error === undefined ? 'unknown' :
      check.error <= 8 ? 'good' : check.error <= 20 ? 'fair' : 'poor');
    badge.disabled = check.shift === undefined;
    badge.textContent = check.error === undefined ? '—' : (check.local ? '≈' : '') + check.error + ' ' + t('ms');
    const detail = check.error === undefined ? t('Insufficient evidence') :
      check.local ? t('Nearest attack only') : t('Matched beats') + ' ' + check.matches + '/' + check.beats;
    badge.title = detail;
    if (check.shift !== undefined) {
      badge.textContent += ' ↗';
      badge.title += ' · ' + t('Auto offset') + ' ' + (check.shift > 0 ? '+' : '') + check.shift + ' ' + t('ms');
      badge.addEventListener('click', () => apply(index));
    }
    cell.title = badge.title;
    badge.setAttribute('aria-label', badge.title + ' · ' + badge.textContent);
    cell.append(badge);
    row.append(cell);
    rows.append(row);
  }
  resultPanel.hidden = false;
}


