import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refinePhaseBreaks } from '../dist/phase-break.js';
import { createIni, createOsu } from '../dist/osu.js';
import { createRhm } from '../dist/rhm.js';
import { unzipSync, strFromU8 } from 'fflate';

function check({ bpm = 120, estimate = bpm, shift = 0, rate = 22000,
  density = 1, drift = 0, fill = false, change = false } = {}) {
  const samples = new Float32Array(80 * rate);
  const period = 60 / bpm;
  const boundary = 0.081 + Math.round(44 / period) * period + shift;
  function hit(time, frequency = 183) {
    for (let i = 0; i < rate * 0.07; i++) {
      const t = i / rate;
      samples[Math.round(time * rate) + i] += Math.sin(2 * Math.PI * frequency * t) * Math.exp(-40 * t);
    }
  }
  for (let t = 0.081; t < 34; t += period) hit(t);
  for (let t = boundary; t < 80; t += period / density + drift) hit(t, change ? 847 : 183);
  if (fill) for (let t = 36.2; t < 39; t += period) hit(t);
  const sections = [{ start: 0, beatOffset: 0.081, bpm: estimate, end: 80 }];
  refinePhaseBreaks(samples, rate, sections);
  return { sections, boundary };
}

for (const options of [
  { shift: 0.097, estimate: 120.03 },
  { shift: -0.099, bpm: 125, rate: 44100 },
  { shift: 0.09, bpm: 93.75, rate: 48000 },
]) {
  test('recovers a phase reset at ' + (options.bpm ?? 120) + ' BPM without a tempo change', () => {
    const { sections, boundary } = check(options);
    assert.equal(sections.length, 2, JSON.stringify(sections));
    assert.equal(sections[0].bpm, options.bpm ?? 120);
    assert.equal(sections[1].bpm, sections[0].bpm);
    assert.ok(Math.abs(sections[0].beatOffset - 0.081) < 0.003);
    assert.ok(Math.abs(sections[1].start - boundary) < 0.003);
    assert.equal(sections[0].end, sections[1].beatOffset);
    assert.equal(sections[1].end, 80);
  });
}

for (const options of [{}, { fill: true }, { density: 2 }, { shift: 0.125 },
  { shift: 0.1, drift: 0.001 }, { shift: 0.1, change: true }]) {
  test('does not split ' + JSON.stringify(options), () => {
    assert.deepEqual(check(options).sections, [{ start: 0, beatOffset: 0.081, bpm: 120, end: 80 }]);
  });
}

test('does not guess between a phase reset and a nearby triplet subdivision', () => {
  assert.equal(check({ shift: -0.084, bpm: 125, rate: 44100 }).sections.length, 1);
});

test('all export formats retain both anchors at identical BPM', () => {
  const { sections } = check({shift: 0.097});
  const result = { duration: 80, mainBpm: 120, segments: sections };
  const expected = sections.map(s => Math.round(s.beatOffset * 1000));
  assert.equal(expected.length, 2);
  assert.deepEqual(JSON.parse(createIni(result)).timings.map(t => Math.round(t[1])), expected);
  const osu = createOsu(result, 'song.mp3').split('[TimingPoints]\r\n')[1].split('\r\n\r\n')[0];
  assert.deepEqual(osu.split('\r\n').map(line => Math.round(Number(line.split(',')[0]))), expected);
  const map = JSON.parse(strFromU8(unzipSync(createRhm(result, 'song.mp3', Uint8Array.of(1))).map));
  assert.deepEqual(map.TimingPoints.map(t => t.OffsetMs), expected);
});