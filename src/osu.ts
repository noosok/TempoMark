import { timingOffset } from './timing.js';
import type { Analysis } from './analyzer.js';

export function createOsu(result: Analysis, audioFilename: string): string {
  const filename = audioFilename.replace(/[\r\n]/g, '');
  const title = filename.replace(/\.[^.]+$/, '');
  const timings = result.segments.map((segment, index) =>
    [(timingOffset(segment, index)) * 1000, 60000 / segment.bpm, 4, 2, 0, 100, 1, 0].join(','),
  );
  return [
    'osu file format v14', '',
    '[General]',
    'AudioFilename: ' + filename,
    'Mode: 0', '',
    '[Metadata]',
    'Title: ' + title,
    'Artist:',
    'Creator:',
    'Version:', '',
    '[Difficulty]',
    'HPDrainRate:5',
    'CircleSize:4',
    'OverallDifficulty:5',
    'ApproachRate:5',
    'SliderMultiplier:1.4',
    'SliderTickRate:1', '',
    '[TimingPoints]',
    ...timings, '',
    '[HitObjects]', '',
  ].join('\r\n');
}

export function createIni(result: Analysis, audioFilename = ''): string {
  return JSON.stringify({
    timings: result.segments.map((segment, index) => [segment.bpm, (timingOffset(segment, index)) * 1000]),
    bookmarks: [],
    vfxObjects: [],
    specialObjects: [],
    noteData: [],
    currentTime: 0,
    beatDivisor: 0,
    exportOffset: 0,
    mappers: '',
    songName: audioFilename.replace(/[\r\n]/g, '').replace(/\.[^.]+$/, ''),
    difficulty: '',
    useCover: true,
    cover: 'Default',
    customDifficulty: '',
    songOffset: '',
    songTitle: '',
    songArtist: '',
    mapCreator: '',
    mapCreatorPersonalLink: '',
    previewStartTime: '',
    previewDuration: '',
    novaCover: '',
    novaIcon: '',
    rating: 0,
    useVideo: false,
    video: '',
  });
}
