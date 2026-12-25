import { refineOpenRamp } from './open-ramp.js';
import { refinePhaseBreaks } from './phase-break.js';
import { refineRamps } from './tempo-ramp.js';
import { checkPulse } from './pulse-check.js';
import { trackFastGrid } from './fast-grid.js';
import { frameRate, similarity } from './rhythm.js';

export interface TempoSegment {
  start: number;
  end: number;
  bpm: number;
  beatOffset?: number;
  /** Audition only, never included in timing exports. */
  previewDelayMs?: number;
}

export interface Analysis {
  duration: number;
  mainBpm: number | null;
  segments: TempoSegment[];
  /** Equivalent whole-track beat-unit interpretations; never local changes. */
  tempoAlternatives?: number[];
}

interface Pulse {
  time: number;
  bpm: number;
  scores: Float64Array;
}

interface TempoGroup {
  start: number;
  readings: number[];
}


const minLag = Math.floor(frameRate * 60 / 210);
const maxLag = Math.ceil(frameRate * 60 / 55);

export function analyze(samples: Float32Array, sampleRate: number, fastGrid: boolean | 'lower' | 'higher' | 'auto' = false): Analysis {
  const duration = samples.length / sampleRate;
  const segments = fastGrid
    ? trackFastGrid(samples, sampleRate, duration, fastGrid === 'lower' ? 75 : 150, fastGrid === 'lower' ? 160 : 320)
    : trackStandardGrid(samples, sampleRate, duration);
  const onset = onsetEnvelope(samples, sampleRate);
  for (const segment of segments) {
    if (segment.beatOffset !== undefined) continue;
    const period = 60 / segment.bpm;
    const start = Math.max(0, Math.ceil(segment.start * frameRate));
    const end = Math.min(onset.length, Math.floor(segment.end * frameRate));
    const bins = Math.max(24, Math.round(period * frameRate));
    const phases = new Float64Array(bins);
    for (let frame = start; frame < end; frame++) {
      const phase = ((frame / frameRate - segment.start) / period) % 1;
      phases[Math.round(phase * bins) % bins] += onset[frame];
    }
    let best = 0;
    let bestScore = -Infinity;
    for (let bin = 0; bin < bins; bin++) {
      const score = phases[bin] + 0.5 * (phases[(bin + bins - 1) % bins] + phases[(bin + 1) % bins]);
      if (score > bestScore) { bestScore = score; best = bin; }
    }
    segment.beatOffset = segment.start + best / bins * period;
  }
  const longest = segments.reduce<TempoSegment | undefined>(
    (best, segment) => !best || segment.end - segment.start > best.end - best.start
      ? segment : best, undefined,
  );
  if (fastGrid === 'auto' && longest) {
    // The tracking lattice is finer than the musical beat. Choose one beat
    // unit for the entire song, never independently for individual passages.
    // Octave-equivalent interpretations cannot be uniquely inferred from audio.
    let factor = 1;
    while (longest.bpm * factor > 150) factor /= 2;
    while (longest.bpm * factor < 75) factor *= 2;
    for (const segment of segments) segment.bpm = Number((segment.bpm * factor).toFixed(2));
    checkPulse(samples, sampleRate, segments, duration);
    refineRamps(samples, sampleRate, segments);
    // A phase reset must not change which tempo dominates the track.
    const main = segments.reduce((best, s) =>
      s.end - s.start > best.end - best.start ? s : best);
    refinePhaseBreaks(samples, sampleRate, segments);
    refineOpenRamp(samples, sampleRate, segments);
    const mainBpm = main.bpm;
    return { duration, mainBpm, segments,
      tempoAlternatives: [mainBpm / 2, mainBpm, mainBpm * 2] };
  }
  for (const segment of segments) segment.bpm = Number(segment.bpm.toFixed(2));
  return { duration, mainBpm: longest?.bpm ?? null, segments };
}

function trackStandardGrid(samples: Float32Array, sampleRate: number, duration: number): TempoSegment[] {
  const novelty = onsetEnvelope(samples, sampleRate);
  return segmentPulses(estimatePulses(novelty), novelty, duration);
}

function onsetEnvelope(samples: Float32Array, sampleRate: number): Float64Array {
  const hop = Math.max(1, Math.round(sampleRate / frameRate));
  const envelope = new Float64Array(Math.floor(samples.length / hop));
  const bassRate = 1 - Math.exp(-2 * Math.PI * 160 / sampleRate);
  const midRate = 1 - Math.exp(-2 * Math.PI * 1900 / sampleRate);
  let low = 0;
  let mid = 0;
  let previous = [0, 0, 0];

  for (let frame = 0; frame < envelope.length; frame++) {
    let bass = 0;
    let middle = 0;
    let treble = 0;
    for (let offset = 0; offset < hop; offset++) {
      const value = samples[frame * hop + offset];
      low += bassRate * (value - low);
      mid += midRate * (value - mid);
      bass += low * low;
      middle += (mid - low) ** 2;
      treble += (value - mid) ** 2;
    }
    const levels = [bass, middle, treble].map(power => Math.log1p(100 * Math.sqrt(power / hop)));
    envelope[frame] = levels.reduce((sum, level, band) => sum + Math.max(0, level - previous[band]), 0);
    previous = levels;
  }
  return envelope;
}

function estimatePulses(envelope: Float64Array): Pulse[] {
  const window = 6 * frameRate;
  const step = frameRate / 2;
  const pulses: Pulse[] = [];
  if (envelope.length < 2 * frameRate) return pulses;

  const lastStart = Math.max(0, envelope.length - window);
  for (let start = 0; ; start = Math.min(start + step, lastStart)) {
    const end = Math.min(start + window, envelope.length);
    const scores = new Float64Array(maxLag + 2);
    let strongest = minLag;
    let bestScore = 0;
    for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
      scores[lag] = similarity(envelope, start, end, lag);
      if (lag < minLag || lag > maxLag) continue;
      const bpm = 60 * frameRate / lag;
      const weight = Math.exp(-0.25 * Math.log2(bpm / 120) ** 2);
      const score = scores[lag] * weight;
      if (score > bestScore) {
        bestScore = score;
        strongest = lag;
      }
    }
    if (bestScore >= 0.18) {
      const left = scores[strongest - 1];
      const center = scores[strongest];
      const right = scores[strongest + 1];
      const curvature = left - 2 * center + right;
      const offset = curvature < 0 ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curvature))) : 0;
      pulses.push({ time: (start + end) / (2 * frameRate), bpm: 60 * frameRate / (strongest + offset), scores });
    }
    if (start === lastStart) return pulses;
  }
}

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return (values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2;
}

function refineBoundary(envelope: Float64Array, estimate: number, before: number, after: number): number {
  const span = Math.round(2 * frameRate);
  const oldLag = Math.round(60 * frameRate / before);
  const newLag = Math.round(60 * frameRate / after);
  let best = -Infinity;
  let result = estimate;
  const first = Math.max(span, Math.round((estimate - 2) * frameRate));
  const last = Math.min(envelope.length - span - 1, Math.round((estimate + 2) * frameRate));
  for (let frame = first; frame <= last; frame++) {
    const score = similarity(envelope, frame - span, frame + 1, oldLag)
      + similarity(envelope, frame, frame + span + 1, newLag)
      - Math.abs(frame / frameRate - estimate) * 0.002;
    if (score > best) {
      best = score;
      result = frame / frameRate;
    }
  }
  return result;
}

function scoreAt(pulse: Pulse, bpm: number): number {
  const lag = 60 * frameRate / bpm;
  const radius = Math.max(1, Math.round(lag * 0.02));
  let score = 0;
  for (let offset = -radius; offset <= radius; offset++) {
    score = Math.max(score, pulse.scores[Math.round(lag) + offset] ?? 0);
  }
  return score;
}

function gridPhase(envelope: Float64Array, start: number, end: number, gridBpm: number) {
  const radiansPerFrame = 2 * Math.PI * gridBpm / (60 * frameRate);
  let x = 0;
  let y = 0;
  let weight = 0;
  for (let frame = Math.max(0, start); frame < Math.min(envelope.length, end); frame++) {
    const value = envelope[frame];
    x += value * Math.cos(frame * radiansPerFrame);
    y += value * Math.sin(frame * radiansPerFrame);
    weight += value;
  }
  return { angle: Math.atan2(y, x), coherence: weight ? Math.hypot(x, y) / weight : 0 };
}

function sharesGrid(envelope: Float64Array, time: number, before: number, after: number): boolean {
  // A 3:2 reading, for example, can put three subdivisions on every old
  // beat and two on every new one. Compare their phase on that shared grid.
  const subdivisions = [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4]];
  const center = Math.round(time * frameRate);
  for (const [low, high] of subdivisions) {
    const [oldDivision, newDivision] = after > before ? [high, low] : [low, high];
    const oldGrid = before * oldDivision;
    const newGrid = after * newDivision;
    if (Math.abs(newGrid / oldGrid - 1) > 0.016) continue;

    const phaseBefore = gridPhase(envelope, center - 3 * frameRate, center, oldGrid);
    const phaseAfter = gridPhase(envelope, center, center + 3 * frameRate, oldGrid);
    const phaseDistance = Math.abs(Math.atan2(
      Math.sin(phaseAfter.angle - phaseBefore.angle), Math.cos(phaseAfter.angle - phaseBefore.angle),
    ));
    if (phaseBefore.coherence >= 0.48 && phaseAfter.coherence >= 0.48 && phaseDistance <= 1.1) {
      return true;
    }
  }
  return false;
}

function segmentPulses(pulses: Pulse[], envelope: Float64Array, duration: number): TempoSegment[] {
  if (!pulses.length) return [];

  const groups: TempoGroup[] = [{ start: 0, readings: [pulses[0].bpm] }];
  for (let index = 1; index < pulses.length; index++) {
    const group = groups[groups.length - 1];
    const reference = median(group.readings.slice(-12));
    const reading = pulses[index];
    if (Math.abs(reading.bpm / reference - 1) < 0.042) {
      group.readings.push(reading.bpm);
      continue;
    }

    const next = pulses.slice(index, index + 6);
    if (next.length < 6 || next[5].time - reading.time > 2.65) continue;
    const candidate = median(next.map(pulse => pulse.bpm));
    const matching = next.filter(pulse => Math.abs(pulse.bpm / candidate - 1) < 0.026);
    if (matching.length < 5 || Math.abs(candidate / reference - 1) < 0.042) continue;

    // Keep the established pulse if successive windows still support it.
    const stronger = matching.filter(pulse =>
      scoreAt(pulse, candidate) > Math.max(0.23, scoreAt(pulse, reference) * 1.22),
    );
    if (stronger.length < 4) continue;

    const estimate = (pulses[index - 1].time + reading.time) / 2;
    const boundary = refineBoundary(envelope, estimate, reference, candidate);
    if (boundary - group.start < 3 || duration - boundary < 2
      || sharesGrid(envelope, boundary, reference, candidate)) continue;

    groups.push({ start: boundary, readings: [candidate] });
  }

  return groups.map((group, index) => ({
    start: group.start,
    end: groups[index + 1]?.start ?? duration,
    bpm: median(group.readings.slice()),
  }));
}

