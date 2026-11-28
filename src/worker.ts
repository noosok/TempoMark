import { analyze } from './analyzer.js';

self.addEventListener('message', (event: MessageEvent<{ samples: Float32Array; sampleRate: number; fastGrid: boolean | 'lower' | 'higher' | 'auto' }>) => {
  try {
    const { samples, sampleRate, fastGrid } = event.data;
    self.postMessage({ result: analyze(samples, sampleRate, fastGrid) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
});
