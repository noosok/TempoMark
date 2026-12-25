import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOsu, createIni } from '../dist/osu.js';

test('exports BPM and millisecond offsets as uninherited osu timings', () => {
  const text = createOsu({
    duration: 60, mainBpm: 180,
    segments: [
      { start: 0, end: 30.123, bpm: 180 },
      { start: 30.123, end: 60, bpm: 220 },
    ],
  }, 'song.mp3');
  assert.ok(text.startsWith('osu file format v14'));
  assert.doesNotMatch(text, /TempoMark|Tempo map|Unknown/i);
  assert.ok(text.includes('Title: song\r\n'));
  assert.ok(text.includes('AudioFilename: song.mp3'));
  const lines = text.split('[TimingPoints]\r\n')[1].split('\r\n\r\n')[0].split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1].split(',')[0], '30123');
  assert.ok(Math.abs(60000 / Number(lines[1].split(',')[1]) - 220) < 1e-8);
  assert.equal(lines[1].split(',')[6], '1');
});

test('INI uses the track title and leaves authorship blank', () => {
  const ini = JSON.parse(createIni({ segments: [] }, 'My.song.mp3'));
  assert.equal(ini.songName, 'My.song');
  assert.equal(ini.mappers, '');
  assert.equal(ini.mapCreator, '');
  assert.equal(ini.customDifficulty, '');
});

test('exports beat phase instead of the section boundary', () => {
  const text = createOsu({
    duration: 10, mainBpm: 120,
    segments: [{ start: 0, end: 10, bpm: 120, beatOffset: 0.308 }],
  }, 'song.mp3');
  assert.ok(text.includes('308,500,4,2,0,100,1,0'));
});

