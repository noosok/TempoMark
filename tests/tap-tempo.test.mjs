import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TapTempo } from '../dist/tap-tempo.js';

test('Tap BPM averages consecutive beats and rounds to hundredths', () => {
  const tap = new TapTempo();
  assert.equal(tap.tap(0), undefined);
  assert.equal(tap.tap(500), 120);
  assert.equal(tap.tap(1001), 119.88);
});

test('Tap BPM starts over after an idle gap and follows a new tapping tempo', () => {
  const tap = new TapTempo();
  tap.tap(0); tap.tap(500);
  assert.equal(tap.tap(5000), undefined);
  assert.equal(tap.tap(5600), 100);
  for (let i = 1; i <= 10; i++) tap.tap(5600 + i * 400);
  assert.equal(tap.tap(10000), 150);
  tap.reset();
  assert.equal(tap.tap(12000), undefined);
});
