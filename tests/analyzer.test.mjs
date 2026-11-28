import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../dist/analyzer.js';

const rate = 22000;

function clickTrack(sections) {
  const length = sections.at(-1).end;
  const samples = new Float32Array(length * rate);
  let start = 0;
  for (const { end, bpm, offsetSeconds = 0 } of sections) {
    for (let time = start + offsetSeconds; time < end - 1e-7; time += 60 / bpm) {
      const offset = Math.round(time * rate);
      for (let i = 0; i < 330; i++) {
        samples[offset + i] = Math.sin(2 * Math.PI * 900 * i / rate) * Math.exp(-i / 70);
      }
    }
    start = end;
  }
  return samples;
}

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${actual} within ${tolerance} of ${expected}`);
}

test('reports one segment for a constant tempo', () => {
  const result = analyze(clickTrack([{ end: 24, bpm: 120 }]), rate);
  assert.equal(result.segments.length, 1);
  near(result.mainBpm, 120, 0.5);
  assert.equal(result.segments[0].start, 0);
  assert.equal(result.segments[0].end, 24);
});

test('detects a change from 120 to 140 BPM at 30 seconds', () => {
  const result = analyze(clickTrack([{ end: 30, bpm: 120 }, { end: 54, bpm: 140 }]), rate);
  assert.equal(result.segments.length, 2);
  near(result.mainBpm, 120, 0.5);
  near(result.segments[1].bpm, 140, 0.6);
  near(result.segments[1].start, 30, 0.6);
  assert.equal(result.segments[0].end, result.segments[1].start);
});

test('reports no tempo for silence', () => {
  const result = analyze(new Float32Array(8 * rate), rate);
  assert.equal(result.mainBpm, null);
  assert.deepEqual(result.segments, []);
});

for (const [base, taps, description] of [
  [100, 200, 'double-time notes'],
  [90, 135, '3:2 subdivisions'],
  [105, 140, '4:3 subdivisions'],
  [150, 75, 'half-time notes'],
]) {
  test('keeps the grid through ' + description, () => {
    const result = analyze(clickTrack([
      { end: 24, bpm: base }, { end: 48, bpm: taps }, { end: 72, bpm: base },
    ]), rate);
    assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
    near(result.mainBpm, base, 0.6);
  });
}

test('finds a slowdown after a genuine acceleration', () => {
  const result = analyze(clickTrack([
    { end: 24, bpm: 120 }, { end: 48, bpm: 140 }, { end: 72, bpm: 110 },
  ]), rate);
  assert.equal(result.segments.length, 3, JSON.stringify(result.segments));
  near(result.segments[1].bpm, 140, 0.6);
  near(result.segments[1].start, 24, 0.6);
  near(result.segments[2].bpm, 110, 0.6);
  near(result.segments[2].start, 48, 0.6);
});

test('allows a 3:2 tempo jump when the common grid shifts phase', () => {
  const result = analyze(clickTrack([
    { end: 24, bpm: 90 }, { end: 48, bpm: 135, offsetSeconds: 1 / 9 },
  ]), rate);
  assert.equal(result.segments.length, 2, JSON.stringify(result.segments));
  near(result.segments[1].bpm, 135, 0.6);
  near(result.segments[1].start, 24, 0.75);
});

test('finds high BPM plateaus in fast-grid mode', () => {
  const result = analyze(clickTrack([
    { end: 20, bpm: 180 }, { end: 40, bpm: 220 }, { end: 60, bpm: 260 },
  ]), rate, true);
  assert.equal(result.segments.length, 3, JSON.stringify(result.segments));
  for (const [index, bpm] of [180, 220, 260].entries()) {
    near(result.segments[index].bpm, bpm, 1);
    near(result.segments[index].start, 20 * index, 0.75);
  }
});

test('fast-grid mode preserves the beat through double-density notes', () => {
  const result = analyze(clickTrack([
    { end: 20, bpm: 180 }, { end: 40, bpm: 360 }, { end: 60, bpm: 180 },
  ]), rate, true);
  assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
  near(result.mainBpm, 180, 1);
});

test('fast-grid mode uses evidence for an intermediate tempo', () => {
  const result = analyze(clickTrack([
    { end: 20, bpm: 180 }, { end: 23, bpm: 200 }, { end: 43, bpm: 220 },
  ]), rate, true);
  assert.deepEqual(result.segments.map(segment => segment.bpm), [180, 200, 220]);
});

test('estimates the beat offset for a delayed constant click track', () => {
  const result = analyze(clickTrack([{ end: 24, bpm: 120, offsetSeconds: 0.308 }]), rate);
  const offset = result.segments[0].beatOffset;
  near(offset, 0.308, 0.025);
});

test('keeps one-second tempo steps in the audio analysis', () => {
  const result = analyze(clickTrack([
    { end: 12, bpm: 180 },
    { end: 13.263, bpm: 190 },
    { end: 14.463, bpm: 200 },
    { end: 15.606, bpm: 210 },
    { end: 30, bpm: 220 },
  ]), rate, true);
  for (const bpm of [180, 190, 200, 210, 220]) {
    assert.ok(result.segments.some(segment => Math.abs(segment.bpm - bpm) < 2), JSON.stringify(result.segments));
  }
});

test('uses the same timeline for exports and metronome anchors', async () => {
  const { timingOffset } = await import('../dist/timing.js');
  const { createIni, createOsu } = await import('../dist/osu.js');
  const result = { duration: 20, mainBpm: 180, segments: [
    { start: 0, end: 10.125, bpm: 180, beatOffset: 0.308 },
    { start: 10.125, end: 20, bpm: 220, beatOffset: 10.3 },
  ] };
  const expected = result.segments.map((segment, index) => timingOffset(segment, index) * 1000);
  assert.deepEqual(JSON.parse(createIni(result)).timings.map(point => point[1]), expected);
  const lines = createOsu(result, 'song.mp3').split('[TimingPoints]\r\n')[1].split('\r\n\r\n')[0].split('\r\n');
  assert.deepEqual(lines.map(line => Number(line.split(',')[0])), expected);
});

test('handles silence in the new tempo tracker', () => {
  assert.deepEqual(analyze(new Float32Array(rate * 5), rate, true).segments, []);
});

test('refines a fractional tempo over a long stable section', () => {
  const result = analyze(clickTrack([{ end: 32, bpm: 183.4 }]), rate, true);
  assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
  near(result.mainBpm, 183.4, 0.15);
});

test('keeps ordered boundaries and finite BPM on short noisy audio', () => {
  let seed = 17;
  const samples = Float32Array.from({ length: rate * 3 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff - 0.5) * 0.1;
  });
  const result = analyze(samples, rate, true);
  for (let i = 0; i < result.segments.length; i++) {
    const segment = result.segments[i];
    assert.ok(Number.isFinite(segment.bpm) && segment.bpm > 0);
    assert.ok(segment.end > segment.start);
    if (i) assert.equal(segment.start, result.segments[i - 1].end);
  }
});

test('keeps the measured beat phase after a tempo change', () => {
  const result = analyze(clickTrack([
    { end: 20, bpm: 180 },
    { end: 45, bpm: 220, offsetSeconds: 0.117 },
  ]), rate, true);
  assert.equal(result.segments.length, 2, JSON.stringify(result.segments));
  const section = result.segments[1];
  const period = 60 / 220;
  const phaseError = Math.abs(((section.start - 20.117 + period / 2) % period + period) % period - period / 2);
  assert.ok(phaseError < 0.025, `Grid phase error: ${phaseError} seconds`);
  assert.equal(section.start, section.beatOffset);
  assert.equal(result.segments[0].end, section.start);
});

test('resolves an opening 4:3 subdivision against the longer main grid', () => {
  const result = analyze(clickTrack([
    { end: 12, bpm: 200 },
    { end: 60, bpm: 150 },
  ]), rate, true);
  assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
  near(result.mainBpm, 150, 0.2);
});

for (const division of [2, 4, 8]) {
  test(`keeps the tempo when beat density changes to 1/${division}`, () => {
    const result = analyze(clickTrack([
      { end: 32, bpm: 180 },
      { end: 40, bpm: 180 * division },
      { end: 56, bpm: 180 },
    ]), rate, true);
    assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
    near(result.mainBpm, 180, 0.2);
  });
}

test('does not flatten a short genuine tempo change inside a mostly constant song', () => {
  const result = analyze(clickTrack([
    { end: 40, bpm: 180 },
    { end: 43, bpm: 200 },
    { end: 80, bpm: 180 },
  ]), rate, true);
  assert.equal(result.segments.length, 3, JSON.stringify(result.segments));
  near(result.segments[1].bpm, 200, 1);
});

for (const bpm of [82, 93.5, 117, 143.25]) {
  test(`automatic beat-unit selection supports ${bpm} BPM without a high-tempo mode`, () => {
    const result = analyze(clickTrack([{ end: 32, bpm }]), rate, 'auto');
    assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
    near(result.mainBpm, bpm, 0.15);
  });
}

test('automatic analysis keeps one beat unit across a real tempo staircase', () => {
  const result = analyze(clickTrack([
    { end: 20, bpm: 180 }, { end: 40, bpm: 220 }, { end: 60, bpm: 260 },
  ]), rate, 'auto');
  assert.equal(result.segments.length, 3, JSON.stringify(result.segments));
  const factor = result.segments[0].bpm / 180;
  for (const [i, bpm] of [180, 220, 260].entries()) near(result.segments[i].bpm, bpm * factor, 0.5);
});

test('a quiet noisy outro does not introduce tempo changes', () => {
  const samples = clickTrack([{ end: 36, bpm: 120 }]);
  let seed = 5;
  for (let i = 30 * rate; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = (seed / 0xffffffff - 0.5) * 0.02;
  }
  const result = analyze(samples, rate, 'auto');
  assert.equal(result.segments.length, 1, JSON.stringify(result.segments));
  near(result.mainBpm, 120, 0.2);
});
