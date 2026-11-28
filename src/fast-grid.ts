import type { TempoSegment } from './analyzer.js';
import { frameRate, similarity } from './rhythm.js';
import { spectralOnsets } from './spectral-onsets.js';
import { confirmTempoChanges } from './grid-validation.js';

const step = 20;

function correlationScores(bands: Float64Array[], minimum: number, maximum: number): Float64Array[][] {
  const frames = bands[0].length;
  const count = Math.ceil(frames / step);
  const result = [120, 450].map(() => Array.from({ length: count }, () => new Float64Array(maximum - minimum + 1)));
  const maxLag = Math.ceil(3 * 60 * frameRate / minimum) + 2;
  const minLag = Math.max(1, Math.floor(60 * frameRate / maximum) - 1);
  const tables = result.map(() => Array.from({ length: count }, () => new Float64Array(maxLag + 1)));
  for (const band of bands) {
    for (let lag = minLag; lag <= maxLag; lag++) {
      const length = Math.max(0, frames - lag);
      const cross = new Float64Array(length + 1);
      const left = new Float64Array(length + 1);
      const right = new Float64Array(length + 1);
      for (let i = 0; i < length; i++) {
        const a = band[i + lag];
        const b = band[i];
        cross[i + 1] = cross[i] + a * b;
        left[i + 1] = left[i] + a * a;
        right[i + 1] = right[i] + b * b;
      }
      for (const [scale, halfWindow] of [120, 450].entries()) {
        for (let frame = 0; frame < count; frame++) {
          const center = frame * step;
          const from = Math.max(0, Math.min(length, center - halfWindow));
          const to = Math.max(from, Math.min(length, center + halfWindow - lag));
          const denominator = Math.sqrt(Math.max(0, left[to] - left[from]) * Math.max(0, right[to] - right[from]));
          const score = denominator > 1e-10 ? (cross[to] - cross[from]) / denominator : 0;
          tables[scale][frame][lag] += Math.max(-1, Math.min(1, score)) / bands.length;
        }
      }
    }
  }
  for (let scale = 0; scale < 2; scale++) {
    for (let frame = 0; frame < count; frame++) {
      const table = tables[scale][frame];
      for (let state = 0; state < result[scale][frame].length; state++) {
        const bpm = minimum + state;
        for (const [multiple, weight] of [[1, 0.5], [2, 0.3], [3, 0.2]]) {
          const lag = frameRate * 60 * multiple / bpm;
          const lower = Math.floor(lag);
          result[scale][frame][state] += weight * (table[lower] + (table[lower + 1] - table[lower]) * (lag - lower));
        }
      }
    }
  }
  return result;
}

function stableTempos(scores: Float64Array[], minimum: number): number[] {
  const strength = Float64Array.from(scores[0], (_, state) => {
    const values = scores.map(row => row[state]).sort((a, b) => a - b);
    return values[Math.floor((values.length - 1) * 0.95)];
  });
  const peaks = Array.from(strength.keys()).filter(i =>
    strength[i] >= (strength[i - 1] ?? -Infinity) && strength[i] >= (strength[i + 1] ?? -Infinity),
  ).sort((a, b) => strength[b] - strength[a]);
  const chosen: number[] = [];
  for (const state of peaks) {
    if (strength[state] < Math.max(0.12, strength[peaks[0]] * 0.35)) continue;
    const bpm = minimum + state;
    const alias = chosen.some(other => Math.abs(Math.log(bpm / other)) < 0.045
      || [0.5, 2, 0.75, 4 / 3, 2 / 3, 1.5].some(ratio => Math.abs(bpm / other - ratio) < 0.025));
    if (!alias) chosen.push(bpm);
  }
  return chosen;
}

export function trackFastGrid(samples: Float32Array, sampleRate: number, duration: number, minimum = 150, maximum = 320): TempoSegment[] {
  if (duration < 2) return [];
  const bands = spectralOnsets(samples, sampleRate);
  const [short, long] = correlationScores(bands, minimum, maximum);
  const anchors = stableTempos(long, minimum);
  const states = maximum - minimum + 1;
  let best = new Float64Array(states);
  const backtrack: Int16Array[] = [];
  let strongest = 0;
  for (let frame = 0; frame < short.length; frame++) {
    const raw = short[frame].map((value, state) => 0.75 * value + 0.25 * long[frame][state]);
    const choices = new Int16Array(states);
    const next = new Float64Array(states);
    for (let state = 0; state < states; state++) {
      const bpm = minimum + state;
      let evidence = raw[state];
      const anchor = anchors.find(value => Math.abs(value - bpm) <= 2);
      if (anchor !== undefined) {
        for (const ratio of [0.75, 4 / 3, 2 / 3, 1.5]) {
          const alias = Math.round(bpm * ratio) - minimum;
          if (alias >= 0 && alias < states) evidence = Math.max(evidence, raw[alias] * 0.95);
        }
        evidence += 0.025 * Math.exp(-(((bpm - anchor) / 2) ** 2));
      }
      strongest = Math.max(strongest, evidence);
      let value = best[state];
      let previous = state;
      for (let other = 0; other < states; other++) {
        const transition = best[other] - 0.1 - 0.015 * Math.min(30, Math.abs(state - other));
        if (transition > value) { value = transition; previous = other; }
      }
      choices[state] = previous;
      next[state] = value + evidence;
    }
    best = next;
    backtrack.push(choices);
  }
  if (strongest < 0.15) return [];
  const path = new Int16Array(backtrack.length);
  let state = best.indexOf(Math.max(...best));
  for (let i = path.length - 1; i >= 0; i--) { path[i] = state; state = backtrack[i][state]; }

  const sections: TempoSegment[] = [];
  for (let i = 0; i < path.length; i++) {
    const bpm = path[i] + minimum;
    const previous = sections.at(-1);
    if (previous && Math.abs(previous.bpm - bpm) <= 2) continue;
    if (previous) previous.end = i * step / frameRate;
    sections.push({ start: i * step / frameRate, end: duration, bpm });
  }
  reconcileMetricalLevels(sections);
  const constant = consistentGrid(sections, bands, short, minimum, duration);
  if (constant) return [constant];
  // Jointly prefer the old grid before the boundary and the new one after it.
  for (let i = 1; i < sections.length; i++) {
    const previous = sections[i - 1];
    const section = sections[i];
    const estimate = section.start;
    const oldLag = Math.round(frameRate * 60 / previous.bpm);
    const newLag = Math.round(frameRate * 60 / section.bpm);
    const half = Math.round(Math.min(0.65, (section.end - estimate) / 2, (estimate - previous.start) / 2) * frameRate);
    if (half < Math.max(oldLag, newLag) + 2) continue;
    let bestBoundary = estimate;
    let bestScore = -Infinity;
    const from = Math.ceil(Math.max(previous.start + 0.1, estimate - 0.6) * frameRate);
    const to = Math.floor(Math.min(section.end - 0.1, estimate + 0.6) * frameRate);
    for (let boundary = from; boundary <= to; boundary++) {
      let score = -0.02 * Math.abs(boundary / frameRate - estimate);
      for (const band of bands) {
        const start = Math.max(0, boundary - half);
        const end = Math.min(band.length, boundary + half);
        score += similarity(band, start, boundary, oldLag) - similarity(band, start, boundary, newLag)
          + similarity(band, boundary, end, newLag) - similarity(band, boundary, end, oldLag);
      }
      if (score > bestScore) { bestScore = score; bestBoundary = boundary / frameRate; }
    }
    previous.end = bestBoundary;
    section.start = bestBoundary;
  }
  refineGrid(sections, bands);
  const count = sections.length;
  confirmTempoChanges(sections, bands);
  if (sections.length !== count) refineGrid(sections, bands);
  const confirmedConstant = consistentGrid(sections, bands, short, minimum, duration);
  if (confirmedConstant) return [confirmedConstant];
  alignBoundaries(sections);
  return sections;
}

// A correlation change locates a neighbourhood, not a beat. Preserve the
// measured phase instead of restarting the metronome at that coarse boundary.
function alignBoundaries(sections: TempoSegment[]): void {
  for (let i = 1; i < sections.length; i++) {
    const section = sections[i];
    const previous = sections[i - 1];
    const period = 60 / section.bpm;
    const phase = section.beatOffset ?? section.start;
    const boundary = phase + Math.round((section.start - phase) / period) * period;
    if (boundary > previous.start && boundary < section.end) {
      section.start = boundary;
      previous.end = boundary;
      section.beatOffset = boundary;
    } else {
      section.beatOffset = section.start;
    }
  }
}

// Check the existing grid across the recording before accepting local tempo
// alternatives. Subdivision changes keep the phase of its harmonics coherent.
export function consistentGrid(sections: TempoSegment[], bands: Float64Array[], scores: Float64Array[], minimum: number, duration: number): TempoSegment | undefined {
  if (sections.length < 2) return;
  const longest = sections.reduce((a, b) => a.end - a.start > b.end - b.start ? a : b);
  const ratios = [0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2];
  const support = sections.filter(section => ratios.some(ratio =>
    Math.abs(section.bpm / (longest.bpm * ratio) - 1) < 0.03,
  )).reduce((sum, section) => sum + section.end - section.start, 0);
  if (support < duration / 2) return;
  let grid: TempoSegment = { start: 0, end: duration, bpm: longest.bpm };
  refineGrid([grid], bands);
  let evidence = phaseEvidence(grid, bands);
  // A syncopated or distorted pattern can win at a metrical alias in every
  // local window. Compare those aliases over the whole recording before
  // treating their local lag changes as separate tempi.
  if (evidence.coherent / Math.max(1e-8, evidence.magnitude) < 0.9) {
    const original = evidence.coherent;
    for (const ratio of [2 / 3, 0.75, 4 / 3, 1.5]) {
      const bpm = longest.bpm * ratio;
      if (bpm < minimum || bpm > minimum + scores[0].length - 1) continue;
      const candidate: TempoSegment = { start: 0, end: duration, bpm };
      refineGrid([candidate], bands);
      const alternative = phaseEvidence(candidate, bands);
      if (alternative.coherent > Math.max(original * 1.5, evidence.coherent)
        && alternative.coherent / Math.max(1e-8, alternative.magnitude) >= 0.65) {
        grid = candidate;
        evidence = alternative;
      }
    }
    if (evidence.coherent <= original * 1.5) return;
  }
  const state = Math.round(grid.bpm) - minimum;
  if (state < 0 || state >= scores[0].length) return;
  // A sustained, strong alternative is evidence of a real change, even when
  // most of the recording is constant. Do not erase short genuine sections.
  let contrary = 0;
  for (const row of scores) {
    // Short-window lag interpolation is imprecise, especially at high BPM.
    // Compare the neighbourhood rather than interpreting that jitter as proof.
    let nearby = -Infinity;
    for (const ratio of [0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2]) {
      const center = Math.round(grid.bpm * ratio) - minimum;
      const radius = Math.ceil(grid.bpm * ratio * 0.03);
      const from = Math.max(0, center - radius), to = Math.min(row.length, center + radius + 1);
      if (to > from) nearby = Math.max(nearby, ...row.subarray(from, to));
    }
    contrary = Math.max(...row) - nearby > 0.2 ? contrary + 1 : 0;
    if (contrary * step / frameRate >= 1) return;
  }
  return grid;
}

function phaseEvidence(grid: TempoSegment, bands: Float64Array[]): { coherent: number; magnitude: number } {
  let coherent = 0;
  let magnitude = 0;
  for (let harmonic = 1; harmonic <= 4; harmonic++) {
    let totalX = 0, totalY = 0, localMagnitude = 0;
    for (let from = 1; from < bands[0].length - 1; from += 4 * frameRate) {
      let x = 0, y = 0;
      const to = Math.min(bands[0].length - 1, from + 4 * frameRate);
      for (let i = from; i < to; i++) {
        const value = (at: number) => bands.reduce((sum, band) => sum + Math.max(0, band[at]), 0);
        const weight = value(i);
        if (weight <= value(i - 1) || weight < value(i + 1)) continue;
        const angle = 2 * Math.PI * i / frameRate * grid.bpm / 60 * harmonic;
        x += weight * Math.cos(angle);
        y += weight * Math.sin(angle);
      }
      totalX += x; totalY += y;
      localMagnitude += Math.hypot(x, y);
    }
    coherent += Math.hypot(totalX, totalY) / harmonic;
    magnitude += localMagnitude / harmonic;
  }
  return { coherent, magnitude };
}

function reconcileMetricalLevels(sections: TempoSegment[]): void {
  const ratios = [0.5, 2, 2 / 3, 1.5, 0.75, 4 / 3];
  const stable = sections.map((section, index) => ({ section, index }))
    .filter(({ section }) => section.end - section.start >= 8);
  for (let i = 1; i < stable.length; i++) {
    const before = stable[i - 1];
    const after = stable[i];
    const low = Math.min(before.section.bpm, after.section.bpm);
    const high = Math.max(before.section.bpm, after.section.bpm);
    if (high - low <= 2 && after.section.start - before.section.end < 2) {
      for (let index = before.index + 1; index < after.index; index++) sections[index].bpm = low;
      continue;
    }
    for (let index = before.index + 1; index < after.index; index++) {
      const section = sections[index];
      if (section.bpm >= low - 2 && section.bpm <= high + 2) continue;
      const alternatives = ratios.map(ratio => section.bpm * ratio)
        .filter(bpm => bpm >= low - 2 && bpm <= high + 2);
      if (alternatives.length) section.bpm = alternatives.reduce((best, bpm) =>
        Math.abs(bpm - (low + high) / 2) < Math.abs(best - (low + high) / 2) ? bpm : best,
      );
      else if (high - low <= 2 && section.end - section.start < 1) section.bpm = low;
    }
  }
  // Merge first: the following plateau may consist of multiple near-identical
  // states. Testing its duration before merging made the opening alias survive.
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(sections[i].bpm - sections[i - 1].bpm) <= 2) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
  // An opening rhythmic alias can be resolved by a much longer following
  // section on the same metrical lattice.
  if (sections.length >= 2) {
    const first = sections[0];
    const next = sections[1];
    if (next.end - next.start > 2 * (first.end - first.start)
      && ratios.some(ratio => Math.abs(first.bpm * ratio / next.bpm - 1) < 0.015)) {
      first.bpm = next.bpm;
    }
  }
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(sections[i].bpm - sections[i - 1].bpm) <= 2) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
}

function refineGrid(sections: TempoSegment[], bands: Float64Array[]): void {
  for (const section of sections) {
    const from = Math.max(1, Math.ceil((section.start + 0.05) * frameRate));
    const to = Math.min(bands[0].length - 1, Math.floor((section.end - 0.05) * frameRate));
    const peaks: Array<{ time: number; weight: number }> = [];
    for (let frame = from; frame < to; frame++) {
      const value = bands.reduce((sum, band) => sum + Math.max(0, band[frame]), 0);
      const before = bands.reduce((sum, band) => sum + Math.max(0, band[frame - 1]), 0);
      const after = bands.reduce((sum, band) => sum + Math.max(0, band[frame + 1]), 0);
      if (value > before && value >= after) peaks.push({ time: frame / frameRate, weight: value });
    }
    let best = -Infinity;
    let bestBpm = section.bpm;
    let bestPhase = 0;
    const radius = section.end - section.start >= 4 ? 300 : 100;
    for (let offset = -radius; offset <= radius; offset++) {
      const bpm = section.bpm + offset / 100;
      let score = 0;
      let phase = 0;
      for (let harmonic = 1; harmonic <= 4; harmonic++) {
        let x = 0;
        let y = 0;
        for (const peak of peaks) {
          const angle = 2 * Math.PI * (peak.time - section.start) * bpm / 60 * harmonic;
          x += peak.weight * Math.cos(angle);
          y += peak.weight * Math.sin(angle);
        }
        score += Math.hypot(x, y) / harmonic;
        if (harmonic === 1) phase = Math.atan2(y, x);
      }
      if (score > best) { best = score; bestBpm = bpm; bestPhase = phase; }
    }
    // Short passages cannot support a reliable fractional estimate.
    if (section.end - section.start >= 4) section.bpm = bestBpm;
    const period = 60 / section.bpm;
    section.beatOffset = section.start + ((bestPhase / (2 * Math.PI) + 1) % 1) * period;
  }
}


