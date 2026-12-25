import type { TempoSegment } from './analyzer.js';
import { frameRate } from './rhythm.js';

// Compare periodic onset evidence, not merely the winning autocorrelation lag.
function coherence(bands: Float64Array[], section: TempoSegment, bpm: number): number {
  const from = Math.max(0, Math.ceil(section.start * frameRate));
  const to = Math.min(bands[0].length, Math.floor(section.end * frameRate));
  let best = 0;
  for (const harmonic of [1, 2, 4]) {
    let x = 0, y = 0, total = 0;
    for (let i = from; i < to; i++) {
      const weight = bands.reduce((sum, band) => sum + Math.max(0, band[i]), 0);
      const angle = 2 * Math.PI * (i / frameRate - section.start) * bpm / 60 * harmonic;
      x += weight * Math.cos(angle);
      y += weight * Math.sin(angle);
      total += weight;
    }
    if (total > 1e-8) best = Math.max(best, Math.hypot(x, y) / total);
  }
  return best;
}

export function confirmTempoChanges(sections: TempoSegment[], bands: Float64Array[]): void {
  if (sections.length < 2) return;
  const longest = sections.reduce((a, b) => a.end - a.start > b.end - b.start ? a : b);
  // A phrase supports a tempo hypothesis; a fill or isolated transient does not.
  // Short steps between two different confirmed tempi are kept for refinement.
  const trusted = sections.map((section, index) => ({ section, index }))
    .filter(({ section }) => (section.end - section.start) * Math.min(section.bpm, longest.bpm) / 60 >= 8
      && coherence(bands, section, section.bpm) >= 0.3);
  if (!trusted.length) return;
  const first = trusted[0], last = trusted.at(-1)!;
  for (let i = 0; i < first.index; i++) sections[i].bpm = first.section.bpm;
  for (let i = last.index + 1; i < sections.length; i++) sections[i].bpm = last.section.bpm;
  for (let i = 1; i < trusted.length; i++) {
    const before = trusted[i - 1], after = trusted[i];
    if (Math.abs(Math.log(before.section.bpm / after.section.bpm)) > 0.01) continue;
    for (let j = before.index + 1; j < after.index; j++) {
      const section = sections[j];
      const oldScore = coherence(bands, section, before.section.bpm);
      const newScore = coherence(bands, section, section.bpm);
      const beats = (section.end - section.start) * Math.min(section.bpm, before.section.bpm) / 60;
      if (beats < 4 || newScore < 0.3 || newScore - oldScore < 0.2) section.bpm = before.section.bpm;
    }
  }
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(Math.log(sections[i].bpm / sections[i - 1].bpm)) < 0.01) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
}
