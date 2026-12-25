import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GraphicEqualizer, normalizeEq, eqPresets } from '../dist/equalizer.js';

test('invalid and incomplete saved EQ settings remain bounded and flat by default', () => {
  const state = normalizeEq({ preamp: Infinity, bands: [100, -100, NaN] });
  assert.equal(state.preamp, 0);
  assert.deepEqual(state.bands, [12, -12, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(normalizeEq(null).preset, 'Flat');
});

test('EQ bypass is unity gain while retaining all user settings for re-enabling', () => {
  const parameter = () => ({ value: 0, setTargetAtTime(value) { this.value = value; } });
  const node = () => ({ gain: parameter(), frequency: parameter(), Q: parameter(),
    connections: [], connect(next) { this.connections.push(next); return next; } });
  const context = { sampleRate: 48000, currentTime: 0, createGain: node, createBiquadFilter: node };
  const eq = new GraphicEqualizer(context, null);
  eq.set(eqPresets.Rock);
  assert.equal(eq.filters.length, 10);
  assert.equal(eq.input.connections[0], eq.filters[0]);
  assert.equal(eq.filters[8].connections[0], eq.output);
  const saved = structuredClone(eq.state);
  eq.set({ enabled: false });
  assert.equal(eq.input.gain.value, 1);
  assert.ok(eq.filters.every(filter => filter.gain.value === 0));
  assert.deepEqual(eq.state.bands, saved.bands);
  eq.set({ enabled: true });
  assert.deepEqual(eq.filters.map(filter => filter.gain.value), saved.bands);
  assert.ok(Math.abs(eq.input.gain.value - 10 ** (saved.preamp / 20)) < 1e-9);
});
