import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectGrid, correctOffsets } from '../dist/grid-check.js';
import { TimingHistory } from '../dist/history.js';
import { refineRamps } from '../dist/tempo-ramp.js';
import { refineOpenRamp } from '../dist/open-ramp.js';

function fixture() {
  const segments = [0.05, 10.105].map((start, i) => ({
    start, beatOffset: start, end: i ? 20 : 10.105, bpm: 120
  }));
  const events = Array.from({length: 40}, (_, i) => ({ms: 80 + 500 * i, strength: 1}));
  return { events, result: {duration:20, mainBpm:120, segments} };
}

test('grid check measures both directions, fixes a single row or all and preserves BPM and undo', () => {
  const { events, result } = fixture();
  const checks = inspectGrid(result, events);
  assert.deepEqual(checks.map(c => c.shift), [30, -25]);
  const history = new TimingHistory();
  history.record(result);
  assert.equal(correctOffsets(result, checks, 1), 1);
  assert.equal(result.segments[0].start, 0.05);
  assert.equal(result.segments[0].end, 10.08);
  assert.equal(correctOffsets(result, inspectGrid(result, events)), 1);
  assert.deepEqual(result.segments.map(s => s.bpm), [120, 120]);
  assert.deepEqual(inspectGrid(result, events).map(c => c.error), [0, 0]);
  history.record(result);
  assert.deepEqual(history.undo(), fixture().result);
  assert.deepEqual(history.redo(), result);
});

test('missing evidence, conflicting phases, drift and a single hit cannot trigger correction', () => {
  const { events, result } = fixture();
  for (const list of [[], events.slice(0, 1), events.flatMap(e => [e, {...e,ms:e.ms+40}]),
    events.map((e,i)=>({...e,ms:e.ms+i*2}))]) {
    const checks = inspectGrid(result, list);
    assert.equal(correctOffsets(result, checks), 0);
  }
  assert.deepEqual(result, fixture().result);
});

const rate = 22000;
function click(samples, time) {
  for (let j = 0; j < rate / 10; j++) {
    samples[Math.round(time * rate) + j] = Math.sin(2 * Math.PI * 85 * j / rate) * Math.exp(-j / 550);
  }
}

for (const [a,b] of [[120,180],[180,120]]) {
  test('recovers BPM interpolated in time from ' + a + ' to ' + b, () => {
    const n = 48, start = 20, end = start + 120*n/(a+b);
    const samples = new Float32Array(Math.round((end+20)*rate));
    const time = k => start + 120*k/(a+Math.sqrt(a*a+(b*b-a*a)*k/n));
    for (let k=-22;k<n+22;k++) click(samples,k<0?start+60*k/a:k>n?end+(k-n)*60/b:time(k));
    const sections = [{start:0, beatOffset:0, end:start+1, bpm:a}];
    for (let i=0;i<5;i++) {
      const t = start+1+(end-start-2)*i/5;
      sections.push({start:t, beatOffset:t, end:t+(end-start-2)/5, bpm:a+(b-a)*(i+1)/6});
    }
    sections.push({start:end-1,beatOffset:end-1,end:end+20,bpm:b});
    refineRamps(samples, rate, sections);
    assert.equal(sections.length, 14);
    for(let i=0;i<=12;i++) assert.ok(Math.abs(sections[i+1].start-time(i*4))<0.015, JSON.stringify(sections));
  });
}

for (const direction of [1,-1]) {
  test('follows a final ramp without a closing plateau, direction ' + direction, () => {
    const times = [20];
    for(let i=0;i<16;i++) times.push(times.at(-1)+0.5+direction*0.006*(i+1));
    const samples = new Float32Array(Math.ceil((times.at(-1)+1)*rate));
    for(const t of times) click(samples,t);
    const sections = [{start:0,beatOffset:0,end:20.1,bpm:120}];
    for(let i=0;i<=8;i++){
      const start = times[2*i]+(i===8?0.008:0.1);
      sections.push({ start, beatOffset:start, end: i===8?times.at(-1)+1:times[2*i+2]+(i===7?0.008:0.1), bpm:120-direction*(i+1)*2 });
    }
    const original = structuredClone(sections);
    refineOpenRamp(new Float32Array(samples.length),rate,sections);
    assert.deepEqual(sections,original);
    refineOpenRamp(samples,rate,sections);
    assert.equal(sections.length,18);
    for(let i=0;i<=16;i++) assert.ok(Math.abs(sections[i+1].start-times[i])<0.009);
  });
}
test('one strong onset is marked as a local estimate only', () => {
  const signal = new Float32Array(500);
  signal[111] = 2;
  const result = { duration: .5, mainBpm: 120, segments: [{start:.1, end:.5, bpm:120}] };
  const [check] = inspectGrid(result, [], signal);
  assert.equal(check.local, true);
  assert.equal(check.error, 11);
  assert.equal(check.shift, undefined);
  signal[84] = 2;
  assert.equal(inspectGrid(result, [], signal)[0].error, undefined);
});
