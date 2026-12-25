import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TimingHistory } from '../dist/history.js';

function analysis(bpm = 120) {
  return { duration: 10, mainBpm: bpm, segments: [{ start: 0, end: 10, bpm, beatOffset: 0.125 }] };
}

test('history preserves snapshots when edits mutate objects in place', () => {
  const history = new TimingHistory();
  const current = analysis();
  history.record(current);
  current.segments[0].bpm = current.mainBpm = 95;
  history.record(current);
  const restored = history.undo();
  assert.deepEqual(restored, analysis());
  restored.segments[0].beatOffset = 9;
  assert.deepEqual(history.redo(), current);
  assert.deepEqual(history.undo(), analysis());
});

test('new edits discard the redo branch while duplicate renders do not add steps', () => {
  const history = new TimingHistory();
  history.record(analysis());
  history.record(analysis(95));
  history.record(analysis(95));
  assert.deepEqual(history.undo(), analysis());
  assert.equal(history.undo(), undefined);
  history.record(analysis(80));
  assert.equal(history.redo(), undefined);
  assert.deepEqual(history.undo(), analysis());
});

test('reset clears both directions and history retains the last 100 edits', () => {
  const history = new TimingHistory();
  for (let bpm = 100; bpm <= 210; bpm++) history.record(analysis(bpm));
  let count = 0;
  while (history.undo()) count++;
  assert.equal(count, 100);
  history.reset();
  assert.equal(history.undo(), undefined);
  assert.equal(history.redo(), undefined);
});
