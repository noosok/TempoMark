import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SessionCache } from '../dist/session-cache.js';

test('the session keeps three tracks and evicts the least recently used track', () => {
  const cache = new SessionCache();
  cache.set('a', { bpm: 95 }); cache.set('b', { bpm: 120 }); cache.set('c', { bpm: 140 });
  const original = cache.get('a'); original.bpm = 100;
  cache.set('d', { bpm: 150 });
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), original);
  assert.equal(cache.get('a').bpm, 100);
  assert.equal(cache.entries().length, 3);
  cache.set('a', original);
  assert.equal(cache.entries().length, 3);
});
