import { strToU8, zipSync } from 'fflate';
import { timingOffset } from './timing.js';
import type { Analysis } from './analyzer.js';

// Rhythia's .rhm container: ZIP entries named "map", "audio", and optional "cover".
// This is a timing template; playable notes must be added in a map editor.
export function createRhm(result: Analysis, audioFilename: string, audio: Uint8Array, cover?: string): Uint8Array {
  if (!audio.length || !result.segments.length || !Number.isFinite(result.duration) || result.duration <= 0) {
    throw new Error('Audio and tempo sections are required for .rhm export.');
  }
  const timingPoints = result.segments.map((segment, index) => {
    const offset = Math.round(timingOffset(segment, index) * 1000);
    if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(segment.bpm) || segment.bpm <= 0) {
      throw new Error('Invalid .rhm timing point.');
    }
    return { OffsetMs: offset, Bpm: Math.round(segment.bpm * 100) / 100 };
  });
  const filename = audioFilename.replace(/[\r\n]/g, '');
  const title = filename.replace(/\.[^.]+$/, '');
  const entries: Record<string, Uint8Array> = { audio };
  const picture = cover?.match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (picture) entries.cover = Uint8Array.from(atob(picture[1]), char => char.charCodeAt(0));
  entries.map = strToU8(JSON.stringify({
    OnlineId: null, OnlineStatus: null, LegacyId: null,
    SongName: title, Title: title, Mappers: [], IsExplicit: false,
    Duration: Math.round(result.duration * 1000), Difficulty: 1,
    CustomDifficultyName: '', StarRating: 0,
    // Leave optional hitsound fields absent, as in the game's own timing templates.
    Notes: [],
    AudioFileName: filename, ImagePath: picture ? 'cover' : null,
    AudioTimingMode: 'Native', TimingPoints: timingPoints,
  }));
  // Audio is usually compressed already; storing it avoids expensive recompression.
  return zipSync(entries, { level: 0 });
}
