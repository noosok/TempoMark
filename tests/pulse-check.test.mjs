import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../dist/analyzer.js';

function track(bpm, offset, rate, division = 0) {
  const samples = new Float32Array(32 * rate);
  function click(t, amp, frequency) {
    for (let i = 0; i < 660; i++) {
      samples[Math.round(t * rate) + i] += amp * Math.sin(2 * Math.PI * frequency * i / rate) * Math.exp(-i / 140);
    }
  }
  for (let t = offset; t < 32; t += 60 / bpm) {
    click(t, division ? 0.6 : 1, division ? 100 : 900);
    if (t > 10 && t < 20) {
      for (let k = 0; k < division; k++) click(t + 0.04 + k * 60 / bpm / division, 0.8, 4600);
    }
  }
  return analyze(samples, rate, 'auto');
}

for (const bpm of [151, 174, 180, 200, 301, 320]) {
  test('preserves clear fast pulses at ' + bpm, () => {
    const result = track(bpm, 0.12, 22000);
    assert.ok(Math.abs(result.mainBpm - bpm) < 0.05, JSON.stringify(result));
  });
}
for (const offset of [0.26, 0.37, 0.49, 1.185]) {
  test('anchors 120 BPM to the first attack at ' + offset, () => {
    const result = track(120, offset, 44100);
    assert.equal(result.mainBpm, 120);
    assert.ok(Math.abs(result.segments[0].beatOffset - offset) < 0.003, JSON.stringify(result));
  });
}
for (const [bpm, division] of [[100,5],[120,5],[128,5],[140,7]]) {
  test('keeps the continuous ' + bpm + ' pulse under a dense treble fill', () => {
    const result = track(bpm, 0.12, 22050, division);
    assert.equal(result.segments.length, 1, JSON.stringify(result));
    assert.ok(Math.abs(result.mainBpm - bpm) < 0.05, JSON.stringify(result));
  });
}

test('auto preserves a genuine short change between equal tempos', () => {
  const rate = 22000;
  const samples = new Float32Array(rate * 43);
  for (const [from, to, bpm] of [[0, 20, 180], [20, 23, 200], [23, 43, 180]]) {
    for (let t = from; t < to - 1e-6; t += 60 / bpm) {
      for (let i = 0; i < 330; i++) {
        samples[Math.round(t * rate) + i] = Math.sin(2 * Math.PI * 900 * i / rate) * Math.exp(-i / 70);
      }
    }
  }
  const { segments } = analyze(samples, rate, 'auto');
  assert.equal(segments.length, 3, JSON.stringify(segments));
  assert.ok(Math.abs(segments[1].bpm / segments[0].bpm - 200 / 180) < 0.01);
});

test('the bass pulse resolves half-beat ambiguity after a quiet intro', async () => {
  const { checkPulse } = await import('../dist/pulse-check.js');
  const rate = 22000;
  const samples = new Float32Array(rate * 24);
  for (let t = 1.37; t < 24; t += 0.5) {
    for (let i = 0; i < 3000; i++) {
      samples[Math.round(t * rate) + i] = Math.sin(2 * Math.PI * 75 * i / rate) * Math.exp(-i / 700);
    }
    for (const dt of [0.125, 0.25, 0.375]) {
      for (let i = 0; i < 200; i++) {
        samples[Math.round((t + dt) * rate) + i] = 0.35 * Math.sin(2 * Math.PI * 4000 * i / rate) * Math.exp(-i / 70);
      }
    }
  }
  const sections = [{ start: 0, end: 24, bpm: 120, beatOffset: 0.12 }];
  checkPulse(samples, rate, sections, 24);
  assert.ok(Math.abs(sections[0].beatOffset - 1.37) < 0.02, JSON.stringify(sections));
});