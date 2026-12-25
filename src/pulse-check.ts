import type { TempoSegment } from './analyzer.js';

export interface Attack { ms: number; strength: number }

// Measure attacks directly in the waveform. Use absolute sample positions so
// fractional samples per millisecond (44.1 kHz) never accumulate rounding error.
export function attacks(samples: Float32Array, rate: number): Attack[] {
  const energy = new Float32Array(Math.ceil(samples.length * 1000 / rate));
  let maximum = 0;
  for (let ms = 0; ms < energy.length; ms++) {
    const end = Math.min(samples.length, Math.round((ms + 1) * rate / 1000));
    let power = 0;
    for (let j = Math.round(ms * rate / 1000); j < end; j++) power += samples[j] ** 2;
    energy[ms] = Math.sqrt(power);
    maximum = Math.max(maximum, energy[ms]);
  }
  const result: Attack[] = [];
  for (let ms = 0; ms < energy.length; ms++) {
    if (energy[ms] < maximum * 0.035 || energy[ms] <= (energy[ms + 1] ?? 0)) continue;
    let floor = 0;
    for (let j = Math.max(0, ms - 9); j < ms - 1; j++) floor = Math.max(floor, energy[j]);
    const strength = energy[ms] - floor;
    if (strength < maximum * 0.03 || strength <= 0) continue;
    const last = result.at(-1);
    if (last && ms - last.ms < 16) {
      if (last.strength >= strength) continue;
      result.pop();
    }
    result.push({ ms, strength });
  }
  return result;
}

// Only replace a segmented estimate when the same pulse is independently
// audible throughout, including inside the suspected tempo changes.
function continuousPulse(events: Attack[], duration: number): TempoSegment | undefined {
  if (events.length < 12) return;
  const counts = new Int32Array(1003);
  for (let i = 1; i < events.length; i++) {
    const gap = events[i].ms - events[i - 1].ms;
    if (gap >= 149 && gap <= 1001) counts[gap]++;
  }
  let mode = 0, support = 0;
  for (let i = 150; i <= 1000; i++) {
    const n = counts[i - 1] + counts[i] + counts[i + 1];
    if (n > support) { support = n; mode = i; }
  }
  if (support < 8 || support < events.length * 0.12) return;
  // Fit the period from runs of consecutive beats, excluding fills.
  let start = 0, beats = 0, elapsed = 0;
  for (let i = 1; i <= events.length; i++) {
    if (i < events.length && Math.abs(events[i].ms - events[i - 1].ms - mode) <= 3) continue;
    const length = i - 1 - start;
    if (length >= 4) {
      beats += length * length;
      elapsed += length * (events[i - 1].ms - events[start].ms);
    }
    start = i;
  }
  if (!beats) return;
  let period = elapsed / beats;
  let origin = events[0].ms;
  const span = events.at(-1)!.ms - origin;
  if (span < duration * 750 || support < 0.45 * span / period) return;
  for (let pass = 0; pass < 2; pass++) {
    let n = 0, x = 0, y = 0, xx = 0, xy = 0, last = -1;
    for (const { ms } of events) {
      const k = Math.round((ms - origin) / period);
      if (Math.abs(ms - origin - k * period) > (pass ? 6 : 14)) continue;
      if (k - last > 2) return;
      last = k;
      n++; x += k; y += ms; xx += k * k; xy += k * ms;
    }
    if (n < 12 || n < 0.96 * (1 + span / period)) return;
    period = (n * xy - x * y) / (n * xx - x * x);
    origin = (y - period * x) / n;
  }
  const bpm = Math.round(6000000 / period) / 100;
  if (bpm < 60 || bpm > 400) return;
  return { start: 0, end: duration, bpm, beatOffset: Math.max(0, origin / 1000) };
}

function bassPhase(samples: Float32Array, rate: number, bpm: number) {
  const period = 60000 / bpm;
  const bins = new Float64Array(Math.round(period));
  const levels = new Float64Array(Math.floor(samples.length * 200 / rate));
  const alpha = 1 - Math.exp(-2 * Math.PI * 150 / rate);
  let low = 0, smooth = 0;
  for (let i = 0; i < levels.length; i++) {
    const end = Math.round((i + 1) * rate / 200);
    for (let j = Math.round(i * rate / 200); j < end; j++) {
      low += alpha * (samples[j] - low);
      smooth += alpha * (low - smooth);
      levels[i] += smooth * smooth;
    }
    levels[i] = Math.sqrt(levels[i]);
    const weight = Math.max(0, levels[i] - (levels[i - 4] ?? 0));
    bins[Math.round(i * 5 % period) % bins.length] += weight;
  }
  const scores = bins.map((_, i) => {
    let score = 0;
    for (let j = -16; j <= 16; j++) score += bins[(i + j + bins.length) % bins.length];
    return score;
  });
  const peak = scores.indexOf(Math.max(...scores));
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  // A 20 ms energy difference peaks after the attack. Compensate for
  // half the analysis window and the low-pass delay.
  return { phase: peak - 12, strength: scores[peak], average,
    opposite: scores[Math.round((peak + period / 2) % period) % scores.length] };
}

// Silence is not evidence for a new tempo. A dying tail still qualifies
// if the audible part contains a sustained, distinct pulse.
function validateOutro(events: Attack[], sections: TempoSegment[]): void {
  if (sections.length < 2) return;
  const last = sections.at(-1)!;
  const previous = sections.at(-2)!;
  const length = last.end - last.start;
  if (length > last.end * 0.2) return;
  const period = 60 / last.bpm;
  const silence = last.end - (events.at(-1)?.ms ?? 0) / 1000;
  if (silence < Math.max(2 * period, length / 4)) return;
  const tail = events.filter(event => event.ms >= last.start * 1000);
  function support(bpm: number): number {
    let best = 0;
    for (const harmonic of [1, 2, 4]) {
      let x = 0, y = 0, total = 0;
      for (const { ms, strength } of tail) {
        const angle = 2 * Math.PI * ms * bpm * harmonic / 60000;
        x += strength * Math.cos(angle);
        y += strength * Math.sin(angle);
        total += strength;
      }
      best = Math.max(best, Math.hypot(x, y) / Math.max(1e-10, total));
    }
    return best;
  }
  if (length - silence >= 2 * period && tail.length >= 3 &&
      (support(last.bpm) >= 0.15 || support(last.bpm) > support(previous.bpm))) return;
  previous.end = last.end;
  sections.pop();
}

// Fold short energy rises onto the measured beat. Look for an attack in
// a narrow neighbourhood, never across subdivisions or tempo boundaries.
function localRise(samples: Float32Array, rate: number, section: TempoSegment) {
  const period = 60000 / section.bpm;
  const anchor = (section.beatOffset ?? 0) * 1000;
  const radius = Math.min(65, Math.floor(period / 8));
  const scores = Array.from({ length: 4 }, () => new Float64Array(2 * radius + 1));
  const lowScores = scores.map(row => new Float64Array(row.length));
  const alpha = 1 - Math.exp(-2 * Math.PI * 145 / rate);
  let low = 0, smooth = 0;
  const history = new Float64Array(10), bass = new Float64Array(10);
  const length = Math.floor(samples.length * 1000 / rate);
  for (let ms = 0; ms < length; ms++) {
    let power = 0, sub = 0;
    const end = Math.round((ms + 1) * rate / 1000);
    for (let j = Math.round(ms * rate / 1000); j < end; j++) {
      low += alpha * (samples[j] - low);
      smooth += alpha * (low - smooth);
      power += samples[j] ** 2;
      sub += smooth ** 2;
    }
    const delta = ms - anchor;
    const index = Math.round(delta - Math.round(delta / period) * period) + radius;
    const part = Math.floor(4 * ms / length);
    if (index >= 0 && index <= 2 * radius) {
      scores[part][index] += Math.max(0, Math.sqrt(power) - history[ms % 10]);
      lowScores[part][index] += Math.max(0, Math.sqrt(sub) - bass[ms % 10]);
    }
    history[ms % 10] = Math.sqrt(power);
    bass[ms % 10] = Math.sqrt(sub);
  }
  function consensus(rows: Float64Array[], limit: number) {
    const votes = rows.map(row => {
      const values = row.map((_, i) => {
        if (Math.abs(i - radius) > limit) return 0;
        let sum = 0;
        for (let j = i - 5; j <= i + 5; j++) sum += row[j] ?? 0;
        return sum;
      });
      const peak = values.indexOf(Math.max(...values));
      return values[peak] > 1.4 * values[radius] ? peak - radius : NaN;
    });
    for (const center of votes) {
      const group = votes.filter(x => Math.abs(x - center) <= 5).sort((a, b) => a - b);
      if (group.length >= 3) return group[Math.floor(group.length / 2)];
    }
  }
  const shift = consensus(scores, 45);
  if (shift !== undefined && Math.abs(shift) >= 8 && anchor + shift >= 0) {
    section.beatOffset = (anchor + shift) / 1000;
  } else {
    // When the bass swells after the attack, delay the audition click only.
    // Keep the chart on the attack and compensate for the 10 ms rise window.
    const bassShift = consensus(lowScores, 60);
    if (bassShift !== undefined && bassShift > 25) section.previewDelayMs = bassShift - 10;
  }
}

export function checkPulse(samples: Float32Array, rate: number, sections: TempoSegment[], duration: number): void {
  const events = attacks(samples, rate);
  const pulse = continuousPulse(events, duration);
  if (pulse) {
    sections.splice(0, sections.length, pulse);
    return;
  }
  if (sections.length > 1) {
    // Removing an unsupported final marker must not re-phase earlier beats.
    validateOutro(events, sections);
    return;
  }
  // On dense mixes, use bass only if it corroborates the existing grid
  // or its offbeat. Never move a tempo boundary based on global evidence.
  if (sections.length !== 1 || duration < 12 || events.length < 12) return;
  const section = sections[0];
  let bass = bassPhase(samples, rate, section.bpm);
  const integer = Math.round(section.bpm);
  if (integer !== section.bpm && Math.abs(integer - section.bpm) <= 0.02) {
    const rounded = bassPhase(samples, rate, integer);
    if (rounded.strength > bass.strength * 1.08 && rounded.strength > rounded.average * 1.6) {
      section.bpm = integer;
      bass = rounded;
    }
  }
  alignBass(section, bass, events[0].ms, duration);
  if (duration >= 30 && events.length > duration * 8) localRise(samples, rate, section);
}

function alignBass(section: TempoSegment, bass: ReturnType<typeof bassPhase>, first: number, duration: number): void {
  if (bass.strength <= 2 * bass.average || bass.strength < 1.1 * bass.opposite) return;
  const period = 60000 / section.bpm;
  const phase = (section.beatOffset ?? 0) * 1000;
  const delta = bass.phase - phase;
  const error = delta - Math.round(2 * delta / period) * period / 2;
  if (Math.abs(error) > period / 8) return;
  const anchor = bass.phase + Math.ceil((first - 25 - bass.phase) / period) * period;
  if (anchor < duration * 1000) section.beatOffset = Math.max(0, anchor / 1000);
}