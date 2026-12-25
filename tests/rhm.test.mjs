import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import { createRhm } from '../dist/rhm.js';

test('rhm keeps original audio bytes and exports edited BPM and beat offsets in milliseconds', () => {
  const audio = Uint8Array.of(0xff, 0xfb, 0x01, 0x02, 0x03);
  const result = { duration: 64.123, mainBpm: 95, segments: [
    { start: 0, end: 30, bpm: 95, beatOffset: 0.308 },
    { start: 30, end: 64.123, bpm: 123.45, beatOffset: 30.5 },
  ] };
  const entries = unzipSync(createRhm(result, '曲 "demo".mp3', audio));
  assert.deepEqual(entries.audio, audio);
  assert.deepEqual(Object.keys(entries).sort(), ['audio', 'map']);
  const map = JSON.parse(strFromU8(entries.map));
  assert.equal(map.AudioFileName, '曲 "demo".mp3');
  assert.equal(map.SongName, '曲 "demo"');
  assert.deepEqual(map.Mappers, []);
  assert.equal(map.CustomDifficultyName, '');
  assert.equal(map.Duration, 64123);
  assert.equal(map.AudioTimingMode, 'Native');
  assert.deepEqual(map.TimingPoints, [{ OffsetMs: 308, Bpm: 95 }, { OffsetMs: 30000, Bpm: 123.45 }]);
  assert.deepEqual(map.Notes, []);
  assert.equal(map.Difficulty, 1);
  assert.equal(map.HitSounds, undefined);
  assert.equal(map.HitSoundIndices, undefined);
  assert.equal(map.OnlineId, null);
  assert.equal(map.ImagePath, null);
});

test('rhm includes cover artwork only when a supported embedded image is available', () => {
  const result = { duration: 1, mainBpm: 120, segments: [{ start: 0, end: 1, bpm: 120 }] };
  const entries = unzipSync(createRhm(result, 'song.wav', Uint8Array.of(1), 'data:image/png;base64,AQIDBA=='));
  assert.deepEqual(entries.cover, Uint8Array.of(1, 2, 3, 4));
  assert.equal(JSON.parse(strFromU8(entries.map)).ImagePath, 'cover');
  const unsupported = unzipSync(createRhm(result, 'song.wav', Uint8Array.of(1), 'https://example.com/cover.png'));
  assert.equal(unsupported.cover, undefined);
});

test('rhm refuses empty audio, missing tempo sections, and invalid timing values', () => {
  const result = { duration: 1, mainBpm: 120, segments: [{ start: 0, end: 1, bpm: 120 }] };
  assert.throws(() => createRhm(result, 'song.wav', new Uint8Array()));
  assert.throws(() => createRhm({ ...result, segments: [] }, 'song.wav', Uint8Array.of(1)));
  assert.throws(() => createRhm({ ...result, segments: [{ start: 0, end: 1, bpm: NaN }] }, 'song.wav', Uint8Array.of(1)));
});
