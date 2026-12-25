import type { TempoSegment } from './analyzer.js';

// Measure broadband attack and the bass swell following a kick.
function attackContrast(samples: Float32Array, rate: number): Float64Array {
  const size = Math.floor(samples.length * 1000 / rate);
  const sub = new Float64Array(size + 1);
  const broadband = new Float64Array(size + 1);
  let low = 0, bass = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 160 / rate);
  for (let i = 0; i < size; i++) {
    const end = Math.round((i + 1) * rate / 1000);
    let power = 0, full = 0;
    for (let j = Math.round(i * rate / 1000); j < end; j++) {
      low += alpha * (samples[j] - low);
      bass += alpha * (low - bass);
      power += bass ** 2;
      full += samples[j] ** 2;
    }
    broadband[i + 1] = broadband[i] + Math.sqrt(full);
    sub[i + 1] = sub[i] + Math.sqrt(power);
  }
  const scores = new Float64Array(size);
  for (let i = 70; i < size - 110; i++) {
    const u = broadband[i] - broadband[i - 70], v = broadband[i + 70] - broadband[i];
    // An isolated hit has no preceding bass. Pin it to the leading edge
    // instead of rewarding every silent window before the hit.
    if (u < 0.1 * v) {
      const prior = broadband[i] - broadband[i - 5];
      const next = broadband[i + 5] - broadband[i];
      scores[i] = 2 * (next - prior) / (next + prior + 0.1);
      continue;
    }
    const left = (sub[i + 20] - sub[i]) * 3, right = sub[i + 100] - sub[i + 40];
    scores[i] = Math.max(-1, Math.min(1, 5 * (v - u) / (v + u + 0.1))) +
      Math.max(-1, Math.min(1, (right - left) / (right + left + 0.1)));
  }
  return scores;
}

// A DAW can interpolate BPM by elapsed time or by beat number. Integrate
// each curve and test it against the actual transients on both sides.
function elapsed(k: number, n: number, a: number, b: number, byTime: boolean): number {
  if (byTime) {
    const instantaneous = Math.sqrt(a * a + (b * b - a * a) * k / n);
    return 120000 * k / (a + instantaneous);
  }
  const slope = (b - a) / n;
  return 60000 * Math.log1p(k * slope / a) / slope;
}

function fit(scores: Float64Array, a: number, b: number, first: number, last: number, byTime: boolean) {
  let best = -Infinity, start = 0, count = 0;
  const before = 60000 / a, after = 60000 / b;
  const estimate = (last - first) / elapsed(1, 1, a, b, byTime);
  for (let n = 16; n <= 160; n += 4) {
    if (Math.abs(n - estimate) > 28) continue;
    const span = elapsed(n, n, a, b, byTime);
    const offsets = Array.from({length: n + 32}, (_, i) => {
      const k = i - 16;
      return Math.round(k < 0 ? k * before : k > n ? span + (k - n) * after : elapsed(k, n, a, b, byTime));
    });
    const from = Math.ceil(Math.max(16 * before, first - 6000, last - span - 3000));
    const to = Math.min(first + 2000, last - span + 6000, scores.length - span - 16 * after);
    for (let t = from; t <= to; t++) {
      let total = 0;
      for (const offset of offsets) total += scores[t + offset];
      const score = total / offsets.length;
      if (score > best) { best = score; start = t; count = n; }
    }
  }
  // Permit a small timing correction for automation quantized by the DAW.
  let adjustment = 0;
  if (best < 0.48) return;
  const span = elapsed(count, count, a, b, byTime);
  const seed = start;
  for (let drift = -20; drift <= 20; drift++) {
    for (let t = seed - 15; t <= seed + 15; t++) {
      let total = 0;
      for (let k = -16; k < count + 16; k++) {
        const ms = k < 0 ? k * before : k > count ? span + drift + (k - count) * after
          : elapsed(k, count, a, b, byTime) + drift * k / count;
        total += scores[Math.round(t + ms)] ?? 0;
      }
      const score = total / (count + 32);
      if (score > best) { best = score; start = t; adjustment = drift; }
    }
  }
  return {start, count, best, adjustment, byTime};
}

function beatScore(scores: Float64Array, sections: TempoSegment[], from: number, to: number) {
  let total = 0, beats = 0;
  for (const section of sections) {
    const step = 60000 / section.bpm;
    const origin = (section.beatOffset ?? section.start) * 1000;
    const first = Math.max(0, Math.ceil((from - origin) / step - 1e-6));
    for (let t = origin + first * step; t < Math.min(to, section.end * 1000) - 0.1; t += step) {
      total += scores[Math.round(t)] ?? 0;
      beats++;
    }
  }
  return total / Math.max(1, beats);
}

function plateauBpm(bpm: number) {
  return Math.abs(Math.round(bpm) - bpm) <= 0.1 ? Math.round(bpm) : bpm;
}

// Only consider a sustained monotone staircase between two long plateaus.
// Validate both halves independently before replacing any existing markers.
export function refineRamps(samples: Float32Array, rate: number, sections: TempoSegment[]): void {
  const anchors = sections.filter(s => s.end - s.start >= 12);
  let scores: Float64Array | undefined;
  for (let i = 1; i < anchors.length; i++) {
    const left = anchors[i - 1], right = anchors[i];
    const lo = sections.indexOf(left), hi = sections.indexOf(right);
    if (hi - lo < 4 || right.start - left.end > 90) continue;
    const a = plateauBpm(left.bpm), b = plateauBpm(right.bpm);
    const direction = Math.sign(b - a);
    const middle = sections.slice(lo + 1, hi + 1);
    const reversals = middle.filter((s, j) => (s.bpm - sections[lo + j].bpm) * direction <= 0);
    if (Math.abs(b - a) < 10 || reversals.length > Math.floor(middle.length / 5) ||
        middle.some(s => s.bpm < Math.min(a, b) - 2 || s.bpm > Math.max(a, b) + 2)) continue;
    scores ??= attackContrast(samples, rate);
    const beatFit = fit(scores, a, b, left.end * 1000, right.start * 1000, false);
    const timeFit = fit(scores, a, b, left.end * 1000, right.start * 1000, true);
    const result = timeFit && (!beatFit || timeFit.best > beatFit.best + 0.02) ? timeFit : beatFit;
    if (!result) continue;
    const { start, count, adjustment, byTime } = result;
    const at = (beat: number) => start + elapsed(beat, count, a, b, byTime) + adjustment * beat / count;
    const end = at(count);
    if (start < left.start * 1000 + 8 * 60000 / a || end > right.end * 1000 - 8 * 60000 / b) continue;
    const ramp: TempoSegment[] = [];
    // Use the mean tempo of each four-beat interval to keep the grid continuous.
    for (let k = 0; k < count; k += 4) {
      const t = at(k), next = at(k + 4);
      ramp.push({ start: t / 1000, beatOffset: t / 1000, end: next / 1000,
        bpm: Number((240000 / (next - t)).toFixed(2)) });
    }
    const mid = at(count / 2);
    const supported = [[start, mid], [mid, end]].every(([from, to]) => {
      const measured = beatScore(scores!, ramp, from, to);
      return measured > 0.35 && measured > beatScore(scores!, sections, from, to) + 0.12;
    });
    if (!supported) continue;
    const period = 60000 / a;
    const origin = (left.beatOffset ?? left.start) * 1000;
    const aligned = start - Math.round((start - origin) / period) * period;
    if (Math.abs(aligned - origin) > Math.min(75, period / 5)) continue;
    if (lo === 0) left.beatOffset = (aligned < 0 ? aligned + period : aligned) / 1000;
    else if (Math.abs(aligned - origin) > 10) continue;
    left.bpm = a;
    left.end = start / 1000;
    right.bpm = b;
    right.start = right.beatOffset = end / 1000;
    sections.splice(lo + 1, hi - lo - 1, ...ramp);
  }
}