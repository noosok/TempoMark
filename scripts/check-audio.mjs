import fs from 'node:fs';
import path from 'node:path';
import { analyze } from '../dist/analyzer.js';
import { timingOffset } from '../dist/timing.js';

// Local-only manifest: PCM fixtures and reference maps never enter the analyzer.
const manifestPath = process.argv[2];
if (!manifestPath) throw new Error('Usage: npm run test:audio -- path/to/manifest.json [report.json]');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
const reports = [];
for (const fixture of manifest) {
  const pcm = fs.readFileSync(path.resolve(path.dirname(manifestPath), fixture.pcm));
  if (pcm.byteLength % 4) throw new Error(`Invalid float32 PCM length: ${fixture.name}`);
  const bytes = Uint8Array.from(pcm);
  const result = analyze(new Float32Array(bytes.buffer), fixture.sampleRate, 'auto');
  const expected = fixture.timings.filter((point, i, all) => !i || point[0] !== all[i - 1][0]);
  const comparisons = expected.map(([bpm, ms]) => {
    const candidate = result.segments.reduce((best, segment, i) => {
      const offset = timingOffset(segment, i) * 1000;
      const score = Math.abs(offset - ms);
      return !best || score < best.score ? { bpm: segment.bpm, offset, score } : best;
    }, undefined);
    const bpmError = candidate ? candidate.bpm - bpm : null;
    const offsetErrorMs = candidate ? candidate.offset - ms : null;
    return { expectedBpm: bpm, expectedOffsetMs: ms, detected: candidate ?? null, bpmError, offsetErrorMs,
      pass: bpmError !== null && Math.abs(bpmError) <= 0.1 && Math.abs(offsetErrorMs) <= 30 };
  });
  const report = { name: fixture.name, expectedSections: expected.length, detectedSections: result.segments.length,
    tempoPass: expected.length === result.segments.length && expected.every(([bpm], i) => Math.abs(result.segments[i].bpm - bpm) <= 0.1),
    fullPass: expected.length === result.segments.length && comparisons.every(row => row.pass), comparisons, result };
  reports.push(report);
  console.log(`${fixture.name}: ${result.segments.length}/${expected.length} sections; tempo ${report.tempoPass ? 'PASS' : 'FAIL'}; full timing ${report.fullPass ? 'PASS' : 'FAIL'}`);
}
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(reports, null, 2));
if (reports.some(report => !report.fullPass)) process.exitCode = 1;
