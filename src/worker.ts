import { rises } from './open-ramp.js';
import { attacks } from './pulse-check.js';
import { analyze } from './analyzer.js';

self.addEventListener('message', (event: MessageEvent<{ samples: Float32Array; sampleRate: number; fastGrid: boolean | 'lower' | 'higher' | 'auto' }>) => {
  try {
    const { samples, sampleRate, fastGrid } = event.data;
    self.postMessage({ result: analyze(samples, sampleRate, fastGrid), events: attacks(samples, sampleRate),
      signal: rises(samples, sampleRate, 0, samples.length * 1000 / sampleRate) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
});
