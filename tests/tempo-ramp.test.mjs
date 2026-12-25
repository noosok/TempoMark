import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refineRamps } from '../dist/tempo-ramp.js';

function fixture(a, b) {
  const rate = 22000;
  const start = 20;
  const duration = 48 * 60 * Math.log(b / a) / (b - a);
  const end = start + duration;
  const samples = new Float32Array(Math.ceil((end + 20) * rate));
  const sections = [{ start: 0, end: start + 2, bpm: a, beatOffset: start % (60 / a) }];
  for (let i = 0; i < 5; i++) {
    const t = start + 2 + i * (duration - 3) / 5;
    sections.push({ start: t, beatOffset: t, end: t + (duration - 3) / 5, bpm: a + (b - a) * (i + 1) / 6 });
  }
  sections.push({ start: end - 1, beatOffset: end - 1, end: end + 20, bpm: b });
  return { start, end, samples, sections, rate };
}

for (const [a, b] of [[150, 180], [180, 150]]) {
  test('tracks a smooth 48-beat change from ' + a + ' to ' + b, () => {
    const { start, end, samples, sections, rate } = fixture(a, b);
    for (let k = -24; k < 72; k++) {
      const t = k < 0 ? start + k * 60 / a : k >= 48 ? end + (k - 48) * 60 / b :
        start + 48 * 60 * Math.log1p(k * (b - a) / (48 * a)) / (b - a);
      for (let j = 0; j < rate / 10; j++) {
        samples[Math.round(t * rate) + j] = Math.sin(2 * Math.PI * 80 * j / rate) * Math.exp(-j / 600);
      }
    }
    refineRamps(samples, rate, sections);
    assert.equal(sections.length, 14);
    assert.ok(Math.abs(sections[1].start - start) < 0.015);
    assert.ok(Math.abs(sections.at(-1).start - end) < 0.015);
    for (const s of sections.slice(1, -1)) {
      assert.ok(Math.abs(s.end - s.start - 240 / s.bpm) < 0.001);
    }
  });
}

test('retains existing markers if audio does not support a ramp', () => {
  const { samples, rate, sections } = fixture(150, 180);
  const original = structuredClone(sections);
  refineRamps(samples, rate, sections);
  assert.deepEqual(sections, original);
});