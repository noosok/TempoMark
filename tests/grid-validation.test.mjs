import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consistentGrid } from '../dist/fast-grid.js';

function fixture() {
  const duration = 48;
  const envelope = new Float64Array(duration * 200);
  // Slightly loose attacks on a constant grid, observed locally at a 3:2 alias.
  for (let time = 0.2; time < duration; time += 0.3) {
    const jitter = 0.02 * Math.sin(Math.floor(time / 4) * 1.7);
    const frame = Math.round((time + jitter) * 200);
    envelope[frame] = 1;
    envelope[frame - 1] = envelope[frame + 1] = 0.4;
  }
  return {
    duration, bands: [envelope], scores: Array.from({ length: 480 }, () => new Float64Array(171)),
    sections: [{ start: 0, end: 20, bpm: 300 }, { start: 20, end: 21, bpm: 240 },
      { start: 21, end: 48, bpm: 300 }],
  };
}

test('rejects a fragmented local alias when another grid has stronger global phase support', () => {
  const f = fixture();
  const result = consistentGrid(f.sections, f.bands, f.scores, 150, f.duration);
  assert.ok(result);
  assert.ok(Math.abs(result.bpm - 200) < 0.1, JSON.stringify(result));
  assert.equal(result.start, 0);
  assert.equal(result.end, f.duration);
});

test('sustained contrary tempo evidence prevents collapsing a recording to one grid', () => {
  const f = fixture();
  for (let frame = 200; frame < 220; frame++) f.scores[frame][230 - 150] = 1;
  assert.equal(consistentGrid(f.sections, f.bands, f.scores, 150, f.duration), undefined);
});
