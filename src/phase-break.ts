import type { TempoSegment } from './analyzer.js';

// Compare short waveforms at 4 kHz. A repeated sound can establish phase
// across a break even when an arrangement switches to twice as many hits.
function repeatedHits(samples: Float32Array, rate: number, section: TempoSegment) {
  const size = Math.floor((section.end - section.start) * 4000);
  const audio = new Float32Array(size);
  const energy = new Float64Array(size + 1);
  for (let i = 0; i < size; i++) {
    audio[i] = samples[Math.round((section.start + i / 4000) * rate)] ?? 0;
    energy[i + 1] = energy[i] + audio[i] ** 2;
  }
  const length = 240; // 60 ms
  const meanPower = energy[size] / size;
  if (meanPower < 1e-10) return [];
  const seeds: { index: number; score: number }[] = [];
  for (let i = 140; i + length < size; i += 4) {
    const before = energy[i] - energy[i - 140];
    const after = energy[i + 140] - energy[i];
    const score = after / (before + 20 * meanPower);
    if (score < 2) continue;
    const last = seeds.at(-1);
    if (last && i - last.index < 520) {
      if (score <= last.score) continue;
      seeds.pop();
    }
    seeds.push({index: i, score});
  }
  function correlation(i: number, j: number) {
    const norm = (energy[i + length] - energy[i]) * (energy[j + length] - energy[j]);
    if (norm < 1e-12) return 0;
    let dot = 0;
    for (let k = 0; k < length; k++) dot += audio[i + k] * audio[j + k];
    return dot / Math.sqrt(norm);
  }
  // Prefer an isolated attack which actually repeats at the expected period.
  const beat = 240000 / section.bpm;
  let seed = -1;
  for (const {index} of seeds.sort((a,b) => b.score - a.score).slice(0, 40)) {
    let count = 0;
    for (let multiple = -8; multiple <= 8; multiple++) {
      if (!multiple) continue;
      const at = index + Math.round(beat * multiple);
      if (at < 10 || at + length + 10 >= size) continue;
      for (let j = at - 10; j <= at + 10; j++) {
        if (correlation(index, j) >= 0.72) { count++; break; }
      }
    }
    if (count >= 4) { seed = index; break; }
  }
  if (seed < 0) return [];
  const hits: number[] = [];
  let strength = 0;
  for (let i = 0; i + length <= size; i++) {
    const score = correlation(seed, i);
    if (score < 0.72) continue;
    if (hits.length && i / 4 - hits.at(-1)! < 100) {
      if (score <= strength) continue;
      hits.pop();
    }
    hits.push(i / 4);
    strength = score;
  }
  return hits;
}
function residual(value: number, period: number): number {
  return value - Math.round(value / period) * period;
}

// Find a narrow peak in the distribution of hit times modulo one beat.
// Keep a single occurrence per beat and never treat subdivisions as resets.
function cluster(hits: number[], period: number) {
  const bins = new Int32Array(Math.round(period));
  for (const t of hits) bins[Math.round(t % period) % bins.length]++;
  const votes = bins.map((_, i) => {
    let n = 0;
    for (let j = -2; j <= 2; j++) n += bins[(i + j + bins.length) % bins.length];
    return n;
  });
  const center = votes.indexOf(Math.max(...votes));
  const aligned = hits.filter(t => Math.abs(residual(t - center, period)) < 3);
  // A stray match in a fill must not set the boundary. Require a run.
  const start = aligned.findIndex((t, i) => aligned[i + 3] - t <= 5 * period);
  if (start < 0) return { phase: center, aligned: [] as number[] };
  aligned.splice(0, start);
  const mean = aligned.reduce((sum, t) => sum + residual(t - center, period), 0) / aligned.length;
  return { phase: center + mean, aligned };
}

function reset(hits: number[], bpm: number, duration: number) {
  const period = 60000 / bpm;
  const one = cluster(hits, period);
  if (one.aligned.length < 16) return;
  const remaining = hits.filter(t => Math.abs(residual(t - one.phase, period / 2)) > 8);
  if (remaining.length < 16) return;
  const two = cluster(remaining, period);
  if (two.aligned.length < 16) return;
  const shift = Math.abs(residual(two.phase - one.phase, period / 2));
  if (shift < 30 || [3, 4, 6, 8, 12].some(div => Math.abs(residual(shift, period / div)) < 6)) return;
  const [before, after] = one.aligned[0] < two.aligned[0] ? [one, two] : [two, one];
  const boundary = after.aligned[0];
  if (boundary - before.aligned.at(-1)! < 3 * period) return;
  for (const group of [before, after]) {
    const first = group.aligned[0], last = group.aligned.at(-1)!;
    if (last - first < 20 * period) return;
    const local = hits.filter(t => t >= first && t <= last);
    const consistent = local.filter(t => Math.abs(residual(t - group.phase, period / 2)) < 4);
    if (consistent.length < local.length * 0.75) return;
    // Both sides must support this period over time, not just near the break.
    const delta = last - first;
    if (Math.abs(residual(delta, period)) > 3) return;
    // Reject a slowly drifting grid even if its endpoints look close.
    const third = Math.floor(group.aligned.length / 3);
    const error = (times: number[]) => times.reduce((sum, t) =>
      sum + residual(t - group.phase, period), 0) / times.length;
    if (Math.abs(error(group.aligned.slice(0, third)) - error(group.aligned.slice(-third))) > 2) return;
  }
  if (before.aligned[0] > duration * 0.3 || after.aligned.at(-1)! < duration * 0.7) return;
  if (before.aligned.length + after.aligned.length < hits.length * 0.5) return;
  return { bpm, phase: before.phase, boundary };
}

export function refinePhaseBreaks(samples: Float32Array, rate: number, sections: TempoSegment[]) {
  for (let i = sections.length - 1; i >= 0; i--) {
    const s = sections[i];
    const duration = (s.end - s.start) * 1000;
    if (duration < 50000 || s.bpm < 60 || s.bpm > 240) continue;
    const hits = repeatedHits(samples, rate, s);
    if (hits.length < 32) continue;
    let result = reset(hits, s.bpm, duration);
    const integer = Math.round(s.bpm);
    if (!result && Math.abs(integer - s.bpm) < 0.05 && integer !== s.bpm) {
      result = reset(hits, integer, duration);
    }
    if (!result) continue;
    const { bpm, phase, boundary } = result;
    if (i > 0 && Math.abs(residual(phase, 60000 / bpm)) > 4) continue;
    const start = s.start + boundary / 1000;
    sections.splice(i + 1, 0, { start, beatOffset: start, end: s.end, bpm });
    s.bpm = bpm;
    s.end = start;
    if (!i) {
      const period = 60000 / bpm;
      const offset = phase > period - 1 ? 0 : Math.max(0, phase);
      s.beatOffset = s.start + offset / 1000;
    }
    delete s.previewDelayMs;
  }
}