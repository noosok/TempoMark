import type { Analysis } from './analyzer.js';
import type { Attack } from './pulse-check.js';
import { moveTiming, timingMoveBounds, timingOffset } from './timing.js';

export interface GridCheck {
  error?: number;
  local?: boolean;
  shift?: number;
  matches: number;
  beats: number;
}

function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b);
  return (sorted[Math.floor(sorted.length / 2)] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}

// A short ramp may contain just one beat. Report its local distance
// separately and never authorize a correction on this evidence alone.
function localCheck(signal: Float32Array | undefined, origin: number, period: number, beats: number): GridCheck {
  const unknown = { beats, matches: 0 };
  if (!signal || beats < 1) return unknown;
  const radius = Math.floor(Math.min(45, period / 5));
  const center = Math.round(origin);
  const from = Math.max(0, center - radius), to = Math.min(signal.length, center + radius + 1);
  let peak = from, sum = 0, rival = 0;
  for (let i = from; i < to; i++) {
    sum += signal[i];
    if (signal[i] > signal[peak]) peak = i;
  }
  for (let i = from; i < to; i++) if (Math.abs(i - peak) > 9) rival = Math.max(rival, signal[i]);
  if (to <= from || signal[peak] < 0.1 || signal[peak] <= 5 * sum / (to - from) ||
      signal[peak] < rival * 1.4 || Math.abs(peak - center) > radius - 5) return unknown;
  return { beats, matches: 1, error: Math.abs(peak - center), local: true };
}

// Measure the cluster of repeated attacks nearest the grid. A single loud
// transient must not outvote several quieter beats. All distances are in ms.
export function inspectGrid(result: Analysis, events: Attack[], signal?: Float32Array): GridCheck[] {
  let cursor = 0;
  return result.segments.map((section, index) => {
    const origin = timingOffset(section, index) * 1000;
    const period = 60000 / section.bpm;
    const radius = Math.floor(Math.min(100, period * 0.3));
    const end = section.end * 1000;
    const beats = Math.max(0, Math.ceil((end - origin - 0.5) / period));
    const unknown = localCheck(signal, origin, period, beats);
    if (radius < 6 || !Number.isFinite(period) || beats < 3) return unknown;
    while (cursor < events.length && events[cursor].ms < origin - radius) cursor++;
    const candidates: { beat: number; delta: number; strength: number }[] = [];
    for (let j = cursor; j < events.length && events[j].ms < end; j++) {
      const event = events[j];
      const beat = Math.round((event.ms - origin) / period);
      const delta = event.ms - origin - beat * period;
      if (beat >= 0 && beat < beats && Math.abs(delta) <= radius) {
        candidates.push({beat, delta, strength: event.strength});
      }
    }
    if (candidates.length < 3) return unknown;
    const cap = 2 * median(candidates.map(c => c.strength));
    const bins = new Float64Array(2 * radius + 1);
    for (const {delta, strength} of candidates) {
      const center = radius + Math.round(delta);
      for (let j = Math.max(0, center - 7); j <= Math.min(2 * radius, center + 7); j++) {
        bins[j] += (8 - Math.abs(j - center)) * Math.min(cap, strength);
      }
    }
    const peak = Math.max(...bins);
    const center = bins.indexOf(peak) - radius;
    const rival = bins.reduce((max, score, i) =>
      Math.abs(i - radius - center) > 14 ? Math.max(score, max) : max, 0);
    const near = candidates.filter(c => Math.abs(c.delta - center) <= 7);
    if (near.length < Math.max(3, beats * 0.25) || peak <= rival * 1.12) return unknown;
    const shifts = near.map(c => c.delta);
    const shift = Math.round(median(shifts));
    const check: GridCheck = { beats, matches: near.length, error: Math.round(median(shifts.map(Math.abs))) };
    const first = near.filter(c => c.beat < beats / 2);
    const last = near.filter(c => c.beat >= beats / 2);
    const [min, max] = timingMoveBounds(result, index);
    const target = Math.round(origin + shift) / 1000;
    // Do not pull a shared downbeat away from a continuous ramp.
    const previous = result.segments[index - 1];
    if (previous) {
      const previousBeat = 60000 / previous.bpm;
      const gap = origin - timingOffset(previous, index - 1) * 1000;
      const shared = Math.abs(gap - Math.round(gap / previousBeat) * previousBeat) < 2;
      if (shared && Math.abs(shift) > 8) return unknown;
    }
    // Editing needs stronger evidence than displaying a measurement.
    if (beats >= 8 && Math.abs(shift) >= 5 && Math.abs(shift) < radius - 2 && target >= min && target <= max &&
        first.length >= 3 && last.length >= 3 && near.length >= beats * 0.55 &&
        peak > rival * 1.55 && Math.abs(median(first.map(c => c.delta)) - median(last.map(c => c.delta))) <= 3) {
      check.shift = shift;
    }
    return check;
  });
}

export function correctOffsets(result: Analysis, checks: GridCheck[], only?: number) {
  let changed = 0;
  for (const [i, check] of checks.entries()) {
    if (check.shift === undefined || (only !== undefined && i !== only)) continue;
    if (moveTiming(result, i, timingOffset(result.segments[i], i) + check.shift / 1000)) changed++;
  }
  return changed;
}