import type { Analysis, TempoSegment } from './analyzer.js';

// The first section can include an intro before its first beat.
// All later tempo changes begin at their measured section boundary.
export function timingOffset(segment: TempoSegment, index: number): number {
  return index === 0 ? segment.beatOffset ?? segment.start : segment.start;
}

function refreshMainBpm(analysis: Analysis): void {
  const longest = analysis.segments.reduce<TempoSegment | undefined>((best, segment) =>
    !best || segment.end - segment.start > best.end - best.start ? segment : best, undefined);
  analysis.mainBpm = longest?.bpm ?? null;
  delete analysis.tempoAlternatives;
}

export function setTimingBpm(analysis: Analysis, index: number, bpm: number): boolean {
  bpm = Math.round(bpm * 100) / 100;
  if (!analysis.segments[index] || !Number.isFinite(bpm) || bpm <= 0) return false;
  if (analysis.segments[index].bpm === bpm) return true;
  delete analysis.segments[index].previewDelayMs;
  analysis.segments[index].bpm = bpm;
  refreshMainBpm(analysis);
  return true;
}

export function timingMoveBounds(analysis: Analysis, index: number): [number, number] {
  const previous = analysis.segments[index - 1];
  const next = analysis.segments[index + 1];
  return [previous ? (Math.floor(timingOffset(previous, index - 1) * 1000) + 1) / 1000 : 0,
    (Math.ceil((next ? timingOffset(next, index + 1) : analysis.duration) * 1000) - 1) / 1000];
}

export function moveTiming(analysis: Analysis, index: number, seconds: number): boolean {
  const segment = analysis.segments[index];
  if (!segment || !Number.isFinite(seconds)) return false;
  seconds = Math.round(seconds * 1000) / 1000;
  const [minimum, maximum] = timingMoveBounds(analysis, index);
  if (seconds < minimum || seconds > maximum) return false;
  delete segment.previewDelayMs;
  segment.start = seconds;
  segment.beatOffset = seconds;
  if (index > 0) analysis.segments[index - 1].end = seconds;
  refreshMainBpm(analysis);
  return true;
}
