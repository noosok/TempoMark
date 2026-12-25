import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPulse } from '../dist/pulse-check.js';
import { SongPlayer } from '../dist/player.js';
import { createIni } from '../dist/osu.js';
import { moveTiming } from '../dist/timing.js';

for (const genuine of [false, true]) {
  test(genuine ? 'retains a pulsed ending followed by silence' : 'rejects a final isolated attack without shifting earlier beats', () => {
    const sections = [{ start: 0, end: 34, bpm: 120, beatOffset: 0.137 },
      { start: 34, end: 40, bpm: 100, beatOffset: 34 }];
    const audio = new Float32Array(22000 * 40);
    for (let i = 0; i < (genuine ? 6 : 1); i++) audio[34 * 22000 + i * 13200] = 1;
    checkPulse(audio, 22000, sections, 40);
    assert.equal(sections.length, genuine ? 2 : 1);
    assert.equal(sections.at(-1).end, 40);
    assert.equal(sections[0].beatOffset, 0.137);
  });
}

test('preview delay follows playback speed without changing exports and clears on manual edit', () => {
  const analysis = { duration: 10, mainBpm: 120, segments: [
    { start: 0, end: 10, bpm: 120, beatOffset: 0.01, previewDelayMs: 40 },
  ] };
  const clicks = [];
  SongPlayer.prototype.update.call({ current: () => 1.4, buffer: { duration: 10 },
    playbackRate: 2, origin: 10, scheduledUntil: 1.4, playing: true, metronome: true, division: 1,
    analysis, zoom: 1, followPlayback: false, viewStart: 0, seek: {}, clock: {},
    format: () => '', draw() {}, click: at => clicks.push(at) });
  assert.equal(clicks.length, 1);
  assert.ok(Math.abs(clicks[0] - 10.775) < 1e-8);
  assert.deepEqual(JSON.parse(createIni(analysis)).timings, [[120, 10]]);
  assert.ok(moveTiming(analysis, 0, 0.035));
  assert.equal(analysis.segments[0].previewDelayMs, undefined);
});