import { timingOffset, timingMoveBounds, moveTiming } from './timing.js';
import { playerIcons } from './icons.js';
import { GraphicEqualizer, eqFrequencies, eqPresets } from './equalizer.js';
import { keyLabel, matchesKey, matchesWheel, preferences, t } from './settings.js';
import type { Analysis } from './analyzer.js';

// Audition delay: let the song transient lead the metronome slightly.
const metronomeDelaySeconds = 0.015;

export class SongPlayer {
  gridColors: string[] = [];
  private gridVisible = false;
  onTimingChange?: (analysis: Analysis) => void;
  get isDraggingTiming(): boolean { return this.draggingTiming !== undefined; }
  private draggingTiming?: { index: number; pointer: number; x: number; original: number; preview: number; follow: boolean };
  private context = new AudioContext();
  private buffer?: AudioBuffer;
  private analysis?: Analysis;
  private source?: AudioBufferSourceNode;
  private clicks = new Set<AudioBufferSourceNode>();
  private origin = 0;
  private position = 0;
  private scheduledUntil = 0;
  private playing = false;
  private restartPosition?: number;
  private playbackRate = 1;
  private division = 1;
  private metronome = false;
  private panel = document.getElementById('player')!;
  private play = document.getElementById('play') as HTMLButtonElement;
  private seek = document.getElementById('seek') as HTMLInputElement;
  private clock = document.getElementById('clock')!;
  private pulse = document.getElementById('pulse')!;
  private followPlayback = true;
  private dragEnabled = false;
  private zoom = 1;
  private viewStart = 0;
  private filePath = '';
  private waveform: number[] = [];
  private cover = document.getElementById('song-cover') as HTMLImageElement;
  private clickBuffer?: AudioBuffer;
  private clickReady: Promise<void>;
  private clickGain = this.context.createGain();
  private music = this.context.createGain();
  private equalizer!: GraphicEqualizer;
  private analyser = this.context.createAnalyser();
  private pulseAnalyser = this.context.createAnalyser();
  private spectrum = new Uint8Array(1024);
  private visualLevels = new Float32Array(64);
  private bassSpectrum = new Float32Array(1024);
  private pulseLevel = 0;
  private reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private lastVisualizerFrame = 0;

  constructor() {
    document.getElementById('play-icon')!.innerHTML = playerIcons.play;
    this.clickReady = fetch(new URL('./click.wav', import.meta.url))
      .then(response => { if (!response.ok) throw new Error('Click sample unavailable'); return response.arrayBuffer(); })
      .then(data => this.context.decodeAudioData(data))
      .then(buffer => { this.clickBuffer = buffer; })
      .catch(error => { console.error('Could not load metronome sample', error); });

    document.getElementById('import-song')!.onclick = () => (document.getElementById('file') as HTMLInputElement).click();
    const title = document.getElementById('song-title')!;
    const stopTitle = () => title.classList.remove('scrolling-title');
    title.addEventListener('mouseenter', () => {
      stopTitle();
      const text = title.firstElementChild as HTMLElement | null;
      if (!text) return;
      const distance = Math.ceil(text.scrollWidth - title.clientWidth);
      if (distance <= 0) return;
      title.style.setProperty('--title-distance', '-' + distance + 'px');
      title.style.setProperty('--title-duration', Math.max(3, distance / 30 + 1) + 's');
      void text.offsetWidth;
      title.classList.add('scrolling-title');
    });
    title.addEventListener('mouseleave', stopTitle);
    window.addEventListener('resize', stopTitle);
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.5;
    this.analyser.minDecibels = -80;
    this.analyser.maxDecibels = -25;
    this.pulseAnalyser.fftSize = 2048;
    this.pulseAnalyser.smoothingTimeConstant = 0.05;
    this.bindEqualizer();
    this.music.connect(this.equalizer.input);
    this.equalizer.output.connect(this.pulseAnalyser);
    this.pulseAnalyser.connect(this.analyser);
    this.analyser.connect(this.context.destination);
    this.clickGain.connect(this.context.destination);
    this.play.onclick = () => this.spaceAction();
    window.addEventListener('keydown', event => this.handleSpaceKey(event), true);
    this.seek.oninput = () => this.jump(this.seek.valueAsNumber);
    this.bindTimingDrag();
    window.addEventListener('resize', () => { if (this.buffer) this.draw(this.current()); });
    const gridButton = document.getElementById('toggle-grid')!;
    gridButton.onclick = () => {
      this.gridVisible = !this.gridVisible;
      gridButton.setAttribute('aria-pressed', String(this.gridVisible));
      if (this.buffer) this.draw(this.current());
    };
    const dragButton = document.getElementById('toggle-drag')!;
    dragButton.onclick = () => {
      this.dragEnabled = !this.dragEnabled;
      dragButton.setAttribute('aria-pressed', String(this.dragEnabled));
      this.seek.style.cursor = 'pointer';
      this.seek.title = '';
      dragButton.blur();
    };
    document.getElementById('restart-moment')!.onclick = () => {
      this.toggleRestartMoment();
      document.getElementById('restart-moment')!.blur();
    };
    for (const [id, offset] of [['previous-bpm', -1], ['current-bpm', 0], ['next-bpm', 1]] as const) {
      document.getElementById(id)!.onclick = () => {
        const segments = this.analysis?.segments ?? [];
        let active = segments.findIndex(segment => this.current() < segment.end);
        if (active < 0) active = segments.length - 1;
        const target = segments[active + offset];
        if (target) this.jump(target.start);
      };
    }
    document.getElementById('song-path')!.onclick = () => {
      const bridge = (window as unknown as { songMetadata?: { reveal(path: string): Promise<void> } }).songMetadata;
      if (this.filePath) void bridge?.reveal(this.filePath);
    };
    document.getElementById('detail-track')!.addEventListener('wheel', event => {
      const wheel = event as WheelEvent;
      if (!this.buffer || (!wheel.ctrlKey && !wheel.shiftKey)) return;
      wheel.preventDefault();
      this.followPlayback = false;
      if (wheel.shiftKey && !wheel.ctrlKey) {
        const span = this.buffer.duration / this.zoom;
        const delta = wheel.deltaY || wheel.deltaX;
        const pixels = wheel.deltaMode === 1 ? delta * 16
          : wheel.deltaMode === 2 ? delta * 300 : delta;
        this.viewStart = Math.max(0, Math.min(
          this.buffer.duration - span,
          this.viewStart + pixels / 600 * span,
        ));
        this.draw(this.current());
        this.seek.min = String(this.viewStart);
        this.seek.max = String(this.viewStart + span);
        this.seek.value = String(this.current());
        return;
      }
      const rect = (wheel.currentTarget as HTMLElement).getBoundingClientRect();
      const fraction = Math.max(0, Math.min(1, (wheel.clientX - rect.left) / rect.width));
      const oldSpan = this.buffer.duration / this.zoom;
      const anchor = this.viewStart + fraction * oldSpan;
      this.zoom = Math.max(1, Math.min(128, this.zoom * (wheel.deltaY < 0 ? 1.4 : 1 / 1.4)));
      const span = this.buffer.duration / this.zoom;
      this.viewStart = Math.max(0, Math.min(this.buffer.duration - span, anchor - fraction * span));
      this.update();
    }, { passive: false });
    const division = document.getElementById('division') as HTMLInputElement;
    const metronome = document.getElementById('metronome') as HTMLInputElement;
    try {
      const savedDivision = Number(localStorage.getItem('tempomark.beatDivision'));
      if (Number.isInteger(savedDivision) && savedDivision >= 1 && savedDivision <= 32) {
        this.division = savedDivision;
      }
      this.metronome = localStorage.getItem('tempomark.metronome') === 'true';
    } catch { /* Use defaults when storage is unavailable. */ }
    division.value = String(this.division);
    document.getElementById('division-label')!.textContent = '1/' + this.division;
    metronome.checked = this.metronome;
    division.oninput = () => {
      this.division = division.valueAsNumber;
      if (this.gridVisible && this.buffer) this.draw(this.current());
      document.getElementById('division-label')!.textContent = '1/' + this.division;
      try { localStorage.setItem('tempomark.beatDivision', String(this.division)); } catch { /* Playback remains available. */ }
      this.resetClicks();
    };
    metronome.onchange = event => {
      this.metronome = (event.target as HTMLInputElement).checked;
      try { localStorage.setItem('tempomark.metronome', String(this.metronome)); } catch { /* Playback remains available. */ }
      this.resetClicks();
    };
    this.bindVolume('music-volume', 'tempomark.musicVolume', 0.5, value => {
      document.getElementById('music-level')!.textContent = Math.round(value * 100) + '%';
      this.music.gain.setTargetAtTime(value * value, this.context.currentTime, 0.015);
    });
    this.bindVolume('click-volume', 'tempomark.clickVolume', 0.5, value => {
      this.setMetronomeVolume(value);
    });
    const divisionRange = document.getElementById('division') as HTMLInputElement;
    divisionRange.addEventListener('input', () => this.paintRange(divisionRange));
    this.paintRange(divisionRange);
    const speed = document.getElementById('playback-speed') as HTMLInputElement;
    speed.addEventListener('input', () => {
      this.setPlaybackRate(speed.valueAsNumber);
      document.getElementById('speed-label')!.textContent = this.playbackRate.toFixed(2) + '×';
      this.paintRange(speed);
      speed.title = this.playbackRate.toFixed(2) + '×';
    });
    this.paintRange(speed);
    speed.title = '1.00×';
    window.addEventListener('wheel', event => {
      if (event.defaultPrevented || !matchesWheel('division', event)
        || !this.buffer || this.draggingTiming || document.querySelector('dialog[open]')) return;
      const target = event.target;
      if (target instanceof Element) {
        if (target.closest('#detail-track')) return;
        if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
          && target !== divisionRange) return;
      }
      const delta = event.deltaY || event.deltaX;
      if (!delta) return;
      event.preventDefault();
      divisionRange.value = String(Math.max(1, Math.min(32,
        divisionRange.valueAsNumber + (delta < 0 ? 1 : -1),
      )));
      divisionRange.dispatchEvent(new Event('input'));
    }, { passive: false });
    this.updateLanguage();

    window.addEventListener('wheel', event => {
      const metronomeVolume = matchesWheel('clickVolume', event);
      const musicVolume = matchesWheel('musicVolume', event);
      if ((!metronomeVolume && !musicVolume) || event.defaultPrevented
        || this.draggingTiming || document.querySelector('dialog[open]')) return;
      const volume = document.getElementById(metronomeVolume ? 'click-volume' : 'music-volume') as HTMLInputElement;
      const target = event.target;
      if (target instanceof Element) {
        if (musicVolume && target.closest('#detail-track')) return;
        if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
          && target !== volume) return;
      }
      const delta = event.deltaY || event.deltaX;
      if (!delta) return;
      event.preventDefault();
      const value = Math.max(0, Math.min(1, volume.valueAsNumber + (delta < 0 ? 0.01 : -0.01)));
      volume.value = String(Math.round(value * 100) / 100);
      volume.dispatchEvent(new Event('input'));
    }, { passive: false });

    window.setInterval(() => {
      this.update();
      this.drawAvatarPulse();
      this.drawVisualizer();
    }, 25);
  }

  private bindEqualizer(): void {
    let saved: unknown;
    try { saved = JSON.parse(localStorage.getItem('tempomark.equalizer') || 'null'); } catch { /* Flat EQ. */ }
    this.equalizer = new GraphicEqualizer(this.context, saved);
    const enabled = document.getElementById('eq-enabled') as HTMLInputElement;
    const preset = document.getElementById('eq-preset') as HTMLSelectElement;
    const controls = document.getElementById('eq-controls')!;
    const inputs: HTMLInputElement[] = [];
    for (const [index, frequency] of [0, ...eqFrequencies].entries()) {
      const label = document.createElement('label'); label.className = 'eq-band';
      if (index === 0) label.classList.add('eq-preamp');
      const output = document.createElement('output'); output.id = 'eq-value-' + index;
      const input = document.createElement('input'); input.id = 'eq-band-' + index;
      input.type = 'range'; input.min = '-12'; input.max = '12'; input.step = '1';
      input.setAttribute('aria-label', index === 0 ? t('Preamp') : frequency + ' Hz');
      const caption = document.createElement('span');
      if (index === 0) { caption.dataset.i18n = 'Preamp'; caption.textContent = t('Preamp'); }
      else caption.textContent = frequency >= 1000 ? frequency / 1000 + 'k' : String(frequency);
      label.append(output, input, caption); controls.append(label); inputs.push(input);
      input.addEventListener('input', () => {
        if (index === 0) this.equalizer.set({ preamp: input.valueAsNumber });
        else {
          const bands = [...this.equalizer.state.bands]; bands[index - 1] = input.valueAsNumber;
          this.equalizer.set({ bands });
        }
        sync();
      });
      input.addEventListener('dblclick', () => { input.value = '0'; input.dispatchEvent(new Event('input')); });
    }
    const sync = () => {
      const state = this.equalizer.state;
      enabled.checked = state.enabled; preset.value = state.preset;
      inputs.forEach((input, i) => {
        const value = i === 0 ? state.preamp : state.bands[i - 1]; input.value = String(value);
        document.getElementById('eq-value-' + i)!.textContent = (value > 0 ? '+' : '') + value;
        input.disabled = !state.enabled;
      });
      controls.classList.toggle('eq-bypassed', !state.enabled);
      try { localStorage.setItem('tempomark.equalizer', JSON.stringify(state)); } catch { /* Remain usable. */ }
      preset.dispatchEvent(new Event('dropdown-refresh'));
    };
    enabled.onchange = () => { this.equalizer.set({ enabled: enabled.checked }); sync(); };
    preset.onchange = () => {
      const selection = eqPresets[preset.value];
      if (selection) { this.equalizer.set(selection); sync(); }
    };
    document.getElementById('reset-eq')!.onclick = () => { this.equalizer.set(eqPresets.Flat); sync(); };
    sync();
    const panel = document.getElementById('audio-panel') as HTMLDialogElement;
    let closing = false;
    const dismiss = () => {
      if (closing) return;
      closing = true; panel.classList.add('closing');
      setTimeout(() => { panel.close(); panel.classList.remove('closing'); closing = false; }, 160);
    };
    document.getElementById('open-audio-settings')!.onclick = () => panel.showModal();
    document.getElementById('close-audio-settings')!.onclick = dismiss;
    panel.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    panel.addEventListener('click', event => { if (event.target === panel) dismiss(); });
  }

  private drawAvatarPulse(): void {
    if (document.hidden) return;
    let target = 0;
    if (this.playing && !this.reduceMotion.matches) {
      this.pulseAnalyser.getFloatFrequencyData(this.bassSpectrum);
      const binHz = this.context.sampleRate / this.pulseAnalyser.fftSize;
      const from = Math.max(1, Math.floor(30 / binHz));
      const until = Math.min(this.bassSpectrum.length, Math.ceil(180 / binHz) + 1);
      let power = 0;
      for (let bin = from; bin < until; bin++) power += 10 ** (this.bassSpectrum[bin] / 10);
      const bass = Math.sqrt(power);
      target = Math.min(1, Math.max(0, bass - 0.002) ** 0.65 * 7);
    }
    this.pulseLevel += (target - this.pulseLevel) * (target > this.pulseLevel ? 0.95 : 0.55);
    if (this.pulseLevel < 0.001 || this.reduceMotion.matches) this.pulseLevel = 0;
    this.play.style.setProperty('--avatar-scale', (1 + this.pulseLevel * 0.24).toFixed(4));
    this.play.style.setProperty('--avatar-pulse', this.pulseLevel.toFixed(4));
  }

  private drawVisualizer(): void {
    if (document.hidden) return;
    if (this.reduceMotion.matches) {
      const now = performance.now();
      if (now - this.lastVisualizerFrame < 200) return;
      this.lastVisualizerFrame = now;
    }
    const canvas = document.getElementById('music-visualizer') as HTMLCanvasElement;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (this.playing) this.analyser.getByteFrequencyData(this.spectrum);
    else this.spectrum.fill(0);
    const ceiling = Math.min(12000, this.context.sampleRate / 2);
    const binHz = this.context.sampleRate / this.analyser.fftSize;
    const anchor = document.getElementById('main-bpm')!.getBoundingClientRect();
    const center = anchor.height > 0 ? anchor.top + anchor.height / 2 : height / 2;
    const centerX = anchor.width > 0 ? anchor.left + anchor.width / 2 : width / 2;
    const maximumHeight = Math.min(700, height * 0.8);
    const spacing = width / this.visualLevels.length;
    const barWidth = Math.max(3, Math.min(10, spacing * 0.45));
    ctx.fillStyle = '#a4a0ac';
    ctx.globalAlpha = 0.24;
    for (let i = 0; i < this.visualLevels.length; i++) {
      const from = Math.max(1, Math.floor(40 * (ceiling / 40) ** (i / this.visualLevels.length) / binHz));
      const to = Math.min(this.spectrum.length, Math.max(from + 1,
        Math.ceil(40 * (ceiling / 40) ** ((i + 1) / this.visualLevels.length) / binHz)));
      let total = 0;
      for (let bin = from; bin < to; bin++) total += this.spectrum[bin];
      const target = to > from ? Math.min(1, (total / (to - from) / 255) ** 1.15 * 1.25) : 0;
      this.visualLevels[i] += (target - this.visualLevels[i]) * 0.5;
      if (this.visualLevels[i] < 0.002) { this.visualLevels[i] = 0; continue; }
      const barHeight = this.visualLevels[i] * maximumHeight;
      ctx.fillRect(centerX + (i + 0.5 - this.visualLevels.length / 2) * spacing - barWidth / 2,
        center - barHeight / 2, barWidth, barHeight);
    }
    ctx.globalAlpha = 1;
  }

  private paintRange(input: HTMLInputElement): void {
    const percent = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100;
    input.style.setProperty('--fill', percent + '%');
    input.title = input.id === 'division' ? '1/' + input.value : Math.round(input.valueAsNumber * 100) + '%';
  }

  private bindTimingDrag(seek: HTMLInputElement = this.seek): void {
    const nearest = (clientX: number): number => {
      if (!this.dragEnabled || !this.buffer || !this.analysis) return -1;
      const rect = seek.getBoundingClientRect();
      const span = this.buffer.duration / this.zoom;
      let found = -1, distance = 9;
      for (const [index, segment] of this.analysis.segments.entries()) {
        const offset = timingOffset(segment, index);
        if (offset < this.viewStart || offset >= this.viewStart + span) continue;
        const x = rect.left + (offset - this.viewStart) / span * rect.width;
        const delta = Math.abs(x - clientX);
        if (delta < distance) { found = index; distance = delta; }
      }
      return found;
    };
    seek.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey) return;
      const index = nearest(event.clientX);
      if (index < 0 || !this.analysis) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const original = timingOffset(this.analysis.segments[index], index);
      this.draggingTiming = { index, pointer: event.pointerId, x: event.clientX, original, preview: original, follow: this.followPlayback };
      this.followPlayback = false;
      seek.setPointerCapture(event.pointerId);
      seek.style.cursor = 'ew-resize';
    }, { capture: true });
    seek.addEventListener('pointermove', event => {
      const drag = this.draggingTiming;
      if (!drag) {
        seek.style.cursor = nearest(event.clientX) >= 0 ? 'ew-resize' : 'pointer';
        seek.title = this.dragEnabled ? t('Drag a red marker to move its timing. Click elsewhere to seek.') : '';
        return;
      }
      if (drag.pointer !== event.pointerId || !this.buffer || !this.analysis) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const rect = seek.getBoundingClientRect();
      const [minimum, maximum] = timingMoveBounds(this.analysis, drag.index);
      const position = drag.original + (event.clientX - drag.x) / rect.width * this.buffer.duration / this.zoom;
      drag.preview = Math.max(minimum, Math.min(maximum, Math.round(position * 1000) / 1000));
      seek.title = t('Section start: ') + Math.round(drag.preview * 1000) + ' ' + t('ms');
      this.draw(this.current());
    }, { capture: true });
    const finish = (event: PointerEvent, commit: boolean) => {
      const drag = this.draggingTiming;
      if (!drag || drag.pointer !== event.pointerId) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.draggingTiming = undefined;
      this.followPlayback = drag.follow;
      if (seek.hasPointerCapture(event.pointerId)) seek.releasePointerCapture(event.pointerId);
      seek.style.cursor = 'pointer';
      if (commit && this.analysis && drag.preview !== drag.original
        && moveTiming(this.analysis, drag.index, drag.preview)) {
        this.resetClicks();
        this.onTimingChange?.(this.analysis);
      }
      this.update();
    };
    seek.addEventListener('pointerup', event => finish(event, true), { capture: true });
    seek.addEventListener('pointercancel', event => finish(event, false), { capture: true });
    seek.addEventListener('lostpointercapture', event => finish(event, false));
  }

  private bindVolume(id: string, key: string, fallback: number, apply: (value: number) => void): void {
    const input = document.getElementById(id) as HTMLInputElement;
    let value = fallback;
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null && saved.trim() !== '' && Number.isFinite(Number(saved))) {
        value = Math.max(0, Math.min(1, Number(saved)));
      }
    } catch { /* Use the default when storage is unavailable. */ }
    input.value = String(value);
    apply(value);
    this.paintRange(input);
    input.oninput = () => {
      apply(input.valueAsNumber);
      this.paintRange(input);
      try { localStorage.setItem(key, input.value); } catch { /* Playback remains available. */ }
    };
  }

  clear(): void {
    document.getElementById('wave-detail')!.hidden = true;
    this.draggingTiming = undefined;
    this.pause();
    this.buffer = undefined;
    this.restartPosition = undefined;
    this.updateRestartControl();
    this.position = 0;
    this.zoom = 1;
    this.followPlayback = true;
    this.viewStart = 0;
    this.analysis = undefined;
    this.waveform = [];
    this.visualLevels.fill(0);
    this.panel.hidden = false;
    document.getElementById('empty-player')!.hidden = false;
    document.getElementById('loaded-player')!.hidden = true;
    document.getElementById('player-options')!.hidden = true;
  }

  load(buffer: AudioBuffer, analysis: Analysis, filename: string, metadata?: { path?: string; size?: number; cover?: string }): void {
    this.clear();
    this.buffer = buffer;
    this.updateRestartControl();
    document.getElementById('wave-detail')!.hidden = false;
    this.analysis = analysis;
    this.seek.max = String(buffer.duration);
    this.seek.value = '0';
    const title = document.getElementById('song-title')!;
    const titleText = document.createElement('span');
    titleText.textContent = filename;
    title.replaceChildren(titleText);
    title.removeAttribute('title');
    document.getElementById('song-path')!.textContent = metadata?.path || filename;
    document.getElementById('song-path')!.title = t('Show in folder');
    this.filePath = metadata?.path || '';
    (document.getElementById('song-path') as HTMLButtonElement).disabled = !this.filePath;
    document.getElementById('song-size')!.textContent = metadata?.size === undefined ? '' : (metadata.size / 1048576).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' MB';
    this.cover.hidden = !metadata?.cover;
    this.cover.removeAttribute('src');
    if (metadata?.cover) {
      this.cover.src = metadata.cover;
    }
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    for (let bin = 0; bin < 16000; bin++) {
      let power = 0;
      let count = 0;
      const from = Math.floor(bin * buffer.length / 16000);
      const end = Math.floor((bin + 1) * buffer.length / 16000);
      for (let sample = from; sample < end; sample += 16) {
        for (const channel of channels) { power += channel[sample] ** 2; count++; }
      }
      this.waveform.push(count ? Math.sqrt(power / count) : 0);
    }
    document.getElementById('empty-player')!.hidden = true;
    document.getElementById('loaded-player')!.hidden = false;
    document.getElementById('player-options')!.hidden = false;
    this.panel.hidden = false;
    this.update();
  }

  refresh(analysis: Analysis): void {
    this.analysis = analysis;
    this.resetClicks();
  }


  jumpToTiming(seconds: number): void {
    if (!this.buffer) return;
    const span = this.buffer.duration / this.zoom;
    this.viewStart = Math.max(0, Math.min(this.buffer.duration - span, seconds - span * 0.2));
    this.followPlayback = true;
    this.jump(seconds);
  }

  private jump(seconds: number): void {
    const resume = this.playing;
    this.pause();
    this.position = Math.max(0, Math.min(this.buffer?.duration ?? 0, seconds));
    if (resume) void this.toggle();
    this.update();
  }

  private current(): number {
    return this.playing ? (this.context.currentTime - this.origin) * this.playbackRate : this.position;
  }

  private toggleRestartMoment(): void {
    if (!this.buffer) return;
    this.restartPosition = this.restartPosition === undefined
      ? Math.round(Math.max(0, Math.min(this.current(), this.buffer.duration - 0.001)) * 1000) / 1000
      : undefined;
    this.updateRestartControl();
    this.update();
  }

  private updateRestartControl(): void {
    const button = document.getElementById('restart-moment') as HTMLButtonElement;
    const enabled = this.restartPosition !== undefined;
    button.disabled = !this.buffer;
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? keyLabel('repeatMoment') + ': ' + t('Repeat moment') + ' · ' + keyLabel('playback') + ': ' + t('Pause / resume')
      : t('Remember current position.') + ' ' + keyLabel('repeatMoment');
    document.getElementById('restart-position')!.textContent = enabled ? this.format(this.restartPosition!) : '';
  }

  updateLanguage(): void {
    this.updateRestartControl();
    this.play.setAttribute('aria-label', t(this.playing ? 'Pause' : 'Play'));
    document.getElementById('division-label')!.title = keyLabel('division') + ' + ' + t('Mouse wheel');
  }

  private handleSpaceKey(event: KeyboardEvent): void {
    const repeatKey = matchesKey('repeatMoment', event);
    const space = event.code === 'Space' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
    if (event.isComposing || (!space && !matchesKey('playback', event) && !repeatKey)) return;
    if (document.querySelector('[data-recording="true"]')) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest('input:not([type="range"]):not([type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
    }
    if (!space && (event.defaultPrevented || document.querySelector('dialog[open]'))) return;
    event.preventDefault();
    if (space) event.stopImmediatePropagation();
    if (!this.buffer || this.draggingTiming || event.repeat) return;
    if (space || matchesKey('playback', event)) this.spaceAction();
    else if (repeatKey) this.toggleRestartMoment();
  }

  private spaceAction(): void {
    if (!this.buffer) return;
    if (this.restartPosition === undefined) { void this.toggle(); return; }
    const restart = this.restartPosition;
    const wasPlaying = this.playing;
    this.pause();
    this.followPlayback = true;
    this.position = restart;
    if (!wasPlaying) void this.toggle();
    this.update();
  }

  private setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) return;
    const resume = this.playing;
    this.pause();
    this.playbackRate = rate;
    if (resume) void this.toggle();
    this.update();
  }

  private async toggle(): Promise<void> {
    if (this.playing) { this.pause(); return; }
    if (!this.buffer) return;
    await this.context.resume();
    await this.clickReady;
    if (this.playing || !this.buffer) return;
    if (this.position >= this.buffer.duration) this.position = 0;
    this.source = this.context.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.playbackRate.value = this.playbackRate;
    this.source.connect(this.music);
    this.origin = this.context.currentTime - this.position / this.playbackRate;
    this.scheduledUntil = this.position;
    this.source.start(0, this.position);
    this.playing = true;
    document.getElementById('play-icon')!.innerHTML = playerIcons.pause;
    this.play.setAttribute('aria-label', t('Pause'));
  }

  private pause(): void {
    this.position = this.current();
    this.playing = false;
    this.source?.stop();
    this.source?.disconnect();
    this.source = undefined;
    document.getElementById('play-icon')!.innerHTML = playerIcons.play;
    this.play.setAttribute('aria-label', t('Play'));
    this.resetClicks();
  }

  private resetClicks(): void {
    for (const click of this.clicks) click.stop();
    this.clicks.clear();
    this.scheduledUntil = this.current();
  }

  private update(): void {
    const time = Math.min(this.current(), this.buffer?.duration ?? 0);
    if (this.buffer) {
      const span = this.buffer.duration / this.zoom;
      if (this.followPlayback && this.playing && (time < this.viewStart || time > this.viewStart + span)) {
        this.viewStart = Math.max(0, Math.min(this.buffer.duration - span, time - span * 0.2));
      }
      this.seek.min = String(this.viewStart);
      this.seek.max = String(this.viewStart + span);
    }
    this.seek.value = String(time);
    this.clock.textContent = this.format(time);
    this.draw(time);
    if (!this.playing) return;
    if (time >= (this.buffer?.duration ?? 0)) { this.pause(); return; }
    if (!this.metronome || !this.analysis) return;
    const until = Math.min(time + 0.12 * this.playbackRate, this.buffer!.duration);
    const from = Math.max(time + 0.005 * this.playbackRate, this.scheduledUntil);
    for (const [index, segment] of this.analysis.segments.entries()) {
      const anchor = timingOffset(segment, index);
      const interval = 60 / segment.bpm / this.division;
      const delay = segment.previewDelayMs === undefined
        ? metronomeDelaySeconds : segment.previewDelayMs / 1000 / this.playbackRate;
      // Rounding BPM to two decimals can leave a second click a fraction
      // of a millisecond before the next section's downbeat.
      const next = this.analysis.segments[index + 1];
      const end = next ? next.start - 0.001 : this.buffer!.duration;
      let beat = Math.max(0, Math.ceil((from - anchor) / interval - 1e-8));
      for (let at = anchor + beat * interval; at < Math.min(until, end); at = anchor + (++beat) * interval) {
        if (at < from || at < segment.start) continue;
        this.click(this.origin + at / this.playbackRate + delay, beat % this.division === 0);
      }
    }
    this.scheduledUntil = until;
  }

  private setMetronomeVolume(value: number): void {
    this.clickGain.gain.setTargetAtTime(value * value, this.context.currentTime, 0.015);
  }

  private click(at: number, accent: boolean): void {
    if (!this.clickBuffer) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.clickBuffer;
    gain.gain.value = accent ? 1.2 : 0.9;
    source.connect(gain).connect(this.clickGain);
    this.clicks.add(source);
    source.onended = () => {
      this.clicks.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
    this.pulse.textContent = accent ? '●' : '·';
  }

  private draw(time: number): void {
    const segments = this.analysis?.segments ?? [];
    const active = segments.findIndex(segment => time >= segment.start && time < segment.end);
    const bpm = (index: number) => segments[index] ? Number(segments[index].bpm.toFixed(2)) + ' BPM' : '—';
    document.getElementById('previous-bpm')!.textContent = bpm(active - 1);
    document.getElementById('current-bpm')!.textContent = bpm(active);
    document.getElementById('next-bpm')!.textContent = active < 0 ? bpm(0) : bpm(active + 1);
    if (!this.buffer) return;
    const span = this.buffer.duration / this.zoom;
    const maximum = Math.max(0.001, ...this.waveform);
    document.getElementById('wave-zoom')!.textContent = '×' + this.zoom.toFixed(1);
    const canvas = document.getElementById('wave') as HTMLCanvasElement;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight - 22;
    if (!width || height <= 0) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(canvas.clientHeight * ratio)) {
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(canvas.clientHeight * ratio);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, canvas.clientHeight);
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#f2f2f2');
    gradient.addColorStop(0.55, '#c9c9c9');
    gradient.addColorStop(1, '#a6a6a6');
    const fraction = (time - this.viewStart) / span;
    const bars = Math.max(1, Math.floor(width / 3));
    for (let i = 0; i < bars; i++) {
      const at = this.viewStart + i / bars * span;
      const first = Math.floor(at / this.buffer.duration * this.waveform.length);
      const last = Math.max(first + 1, Math.ceil((at + span / bars) / this.buffer.duration * this.waveform.length));
      let power = 0;
      for (let j = first; j < Math.min(last, this.waveform.length); j++) power = Math.max(power, this.waveform[j]);
      const bar = Math.max(2, Math.sqrt(power / maximum) * (height - 15));
      ctx.fillStyle = gradient;
      ctx.globalAlpha = at <= time ? 0.80 : 0.38;
      ctx.beginPath();
      ctx.roundRect(i / bars * width, (height - bar) / 2 + 5, 2, bar, 1);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.gridVisible) {
      // Thin out the lines at overview zoom. Keep every line tied to the
      // metronome anchor, including when a marker is being dragged.
      for (const [index, segment] of segments.entries()) {
        const anchor = this.draggingTiming?.index === index ? this.draggingTiming.preview : timingOffset(segment, index);
        const end = this.draggingTiming?.index === index + 1 ? this.draggingTiming.preview : segment.end;
        const beat = 60 / segment.bpm;
        if (!(beat > 0) || !Number.isFinite(beat) || end <= this.viewStart || anchor >= this.viewStart + span) continue;
        const spacing = beat * width / span;
        // Only show subdivisions that coincide with real metronome clicks.
        const division = this.division ?? 1;
        let visible = division;
        while (visible > 1 && (spacing / visible < 3 || division % visible !== 0)) visible--;
        const stride = spacing < 5 ? 2 ** Math.ceil(Math.log2(5 / spacing)) : 1 / visible;
        const first = Math.max(0, Math.ceil((this.viewStart - anchor) / (beat * stride)));
        ctx.strokeStyle = this.gridColors?.[index] ?? '#afb5c2';
        ctx.lineWidth = 1;
        for (let n = first; n < first + width + 1; n++) {
          const at = anchor + n * stride * beat;
          if (at >= Math.min(end - 0.001, this.viewStart + span)) break;
          const x = Math.floor((at - this.viewStart) / span * width) + 0.5;
          const minor = n % visible !== 0;
          const strong = !minor && (n / visible) % 4 === 0;
          ctx.globalAlpha = minor ? 0.29 : strong ? 0.86 : 0.52;
          ctx.beginPath(); ctx.moveTo(x, minor ? 13 : strong ? 1 : 6); ctx.lineTo(x, height); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    if (this.restartPosition !== undefined) {
      const x = (this.restartPosition - this.viewStart) / span * width;
      if (x >= 0 && x < width) {
        ctx.fillStyle = '#8ebcf1';
        ctx.fillRect(Math.max(0, x - 1), 0, 2, height);
      }
    }
    ctx.fillStyle = '#b5b5b5'; ctx.font = '10px Segoe UI';
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(fraction * width, 0); ctx.lineTo(fraction * width, height); ctx.stroke();
    // Keep the first beat offset visible, including a timing at zero.
    ctx.strokeStyle = '#ef5862'; ctx.fillStyle = '#ef5862'; ctx.lineWidth = 1;
    for (const [index, segment] of segments.entries()) {
      const at = this.draggingTiming?.index === index ? this.draggingTiming.preview : timingOffset(segment, index);
      if (at < this.viewStart || at >= this.viewStart + span) continue;
      const x = Math.max(0.5, (at - this.viewStart) / span * width);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]
      .find(value => value * width >= 80 * span) ?? Math.ceil(80 * span / width);
    ctx.fillStyle = '#aaa';
    ctx.font = '11px Segoe UI';
    for (let n = Math.ceil(this.viewStart / step); n * step < this.viewStart + span; n++) {
      const x = Math.round((n * step - this.viewStart) / span * width);
      ctx.fillRect(x, height + 2, 1, 4);
      if (x + 62 < width) ctx.fillText(this.format(n * step + 0.000001), x + 3, height + 15);
    }
  }

  private format(seconds: number): string {
    return Math.floor(seconds / 60) + ':' + Math.floor(seconds % 60).toString().padStart(2, '0') + '.' + Math.floor(seconds * 1000 % 1000).toString().padStart(3, '0');
  }
}
