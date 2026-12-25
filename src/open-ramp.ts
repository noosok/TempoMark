import type { TempoSegment } from './analyzer.js';

export function rises(samples: Float32Array, rate: number, from: number, to: number) {
  const size = Math.floor(to - from);
  const energy = new Float32Array(size), bass = energy.slice(), high = energy.slice(), score = energy.slice();
  let low = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 125 / rate);
  for (let i = 0; i < size; i++) {
    let v = 0, e = 0, h = 0;
    const end = Math.round((from + i + 1) * rate / 1000);
    for (let j = Math.round((from + i) * rate / 1000); j < end; j++) {
      low += alpha * (samples[j] - low);
      v += samples[j] ** 2;
      e += low ** 2;
      h += (samples[j] - (samples[j - 1] ?? 0)) ** 2;
    }
    energy[i] = Math.sqrt(v);
    bass[i] = Math.sqrt(e);
    high[i] = Math.sqrt(h);
    if (i >= 6) score[i] = Math.max(0, high[i] - high[i - 6]) +
      0.5 * (Math.max(0, energy[i] - energy[i - 6]) + Math.max(0, bass[i] - bass[i - 6]));
  }
  return score;
}

function follow(signal: Float32Array, initial: number, interval: number) {
  const points = [initial];
  let step = interval, slope = 0;
  for (let k = 1; k <= 192; k++) {
    const expected = points[k - 1] + step + slope;
    const radius = Math.max(6, Math.min(20, step * 0.05));
    if (expected + radius >= signal.length) break;
    let best = 0, at = 0;
    for (let j = Math.ceil(expected - radius); j <= expected + radius; j++) {
      const weight = signal[j] * (1 - 0.4 * ((j - expected) / radius) ** 2);
      if (weight > best) { best = weight; at = j; }
    }
    if (best <= 0) break;
    let higher = 0;
    for (let j = Math.round(at - step * 0.24); j <= at + step * 0.24; j++) {
      if (signal[j] > signal[at]) higher++;
    }
    if (higher > 2 || Math.abs(at - expected) > radius * 0.92) break;
    points.push(at);
    const n = Math.min(k, 4);
    const recent = (at - points[k - n]) / n;
    if (k >= 2 * n) {
      const previous = (points[k - n] - points[k - 2 * n]) / n;
      slope = (recent - previous) / n;
    }
    step = recent + slope * (n - 1) / 2;
    if (step < interval * 0.5 || step > interval * 2.5) break;
  }
  return points;
}
// A final ritardando or accelerando may have no stable plateau on its far
// side. Require successive attacks, a persistent trend and a safe join.
export function refineOpenRamp(samples: Float32Array, rate: number, sections: TempoSegment[]) {
  const anchor = sections.findLastIndex((s, i) => s.end - s.start >= 16 && i + 6 < sections.length);
  if (anchor < 0 || sections.length - anchor < 7) return;
  const left = sections[anchor];
  const direction = Math.sign(sections[anchor + 1].bpm - left.bpm);
  if (!direction || sections.slice(anchor + 1, anchor + 6).some((s, j) =>
    (s.bpm - sections[anchor + j].bpm) * direction <= 0)) return;
  const period = 60000 / left.bpm;
  const origin = (left.beatOffset ?? left.start) * 1000;
  const start = origin + Math.round((left.end * 1000 - origin) / period) * period;
  const from = Math.max(0, Math.floor(start - 1000));
  const end = sections.at(-1)!.end * 1000;
  if (end - start < 8 * period || end - start > 90000) return;
  const signal = rises(samples, rate, from, end);
  let best: { times: number[]; join: number } | undefined;
  for (const division of [1, 2, 4]) {
    if (period / division < 90) continue;
    const points = follow(signal, start - from, period / division);
    const times = [start];
    let last = period;
    for (let k = division; k < points.length; k += division) {
      const t = from + points[k];
      const step = t - times.at(-1)!;
      const change = (last - step) * direction / last;
      if (change < -0.005 || change > 0.1) break;
      times.push(t);
      last = step;
      if (times.length < 11 || Math.abs(step / period - 1) < 0.1) continue;
      const join = sections.findIndex((s, j) => j > anchor + 4 && Math.abs(s.start * 1000 - t) <= 25);
      const reachesEnd = end - t < 30;
      if (!reachesEnd && (join < 0 || sections[join].end * 1000 - t < 100)) continue;
      if (!best || times.length > best.times.length) best = { times: times.slice(), join: reachesEnd ? sections.length : join };
    }
  }
  if (!best) return;
  const { times, join } = best;
  const ramp: TempoSegment[] = [];
  if (join === sections.length) times[times.length - 1] = end;
  else sections[join].start = sections[join].beatOffset = times.at(-1)! / 1000;
  for (let i = 1; i < times.length; i++) {
    const start = times[i - 1] / 1000;
    ramp.push({ start, beatOffset: start, end: times[i] / 1000,
      bpm: Number((60000 / (times[i] - times[i - 1])).toFixed(2)) });
  }
  left.end = start / 1000;
  sections.splice(anchor + 1, join - anchor - 1, ...ramp);
}