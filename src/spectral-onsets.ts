import FFT from 'fft.js';
import { frameRate } from './rhythm.js';

export function spectralOnsets(samples: Float32Array, sampleRate: number): Float64Array[] {
  const size = 1024;
  const fft = new FFT(size);
  const spectrum = fft.createComplexArray();
  const input = new Float64Array(size);
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const previous = new Float64Array(size / 2);
  const average = new Float64Array(size / 2);
  const frames = Math.ceil(samples.length * frameRate / sampleRate);
  const bands = Array.from({ length: 5 }, () => new Float64Array(frames));
  const edges = [0, 160, 650, 2200, 5200, sampleRate / 2];
  for (let frame = 0; frame < frames; frame++) {
    const center = Math.round(frame * sampleRate / frameRate);
    for (let i = 0; i < size; i++) input[i] = (samples[center + i - size / 2] ?? 0) * window[i];
    fft.realTransform(spectrum, input);
    for (let bin = 1; bin < size / 2; bin++) {
      const magnitude = Math.hypot(spectrum[2 * bin], spectrum[2 * bin + 1]) / size;
      average[bin] += 0.01 * (magnitude - average[bin]);
      const whitened = magnitude / (average[bin] + 0.0001) ** 0.65;
      const flux = Math.max(0, whitened - previous[bin]);
      previous[bin] = whitened;
      const frequency = bin * sampleRate / size;
      const band = edges.findIndex((edge, index) => index < 5 && frequency >= edge && frequency < edges[index + 1]);
      if (band >= 0) bands[band][frame] += flux;
    }
  }
  // Remove the local energy floor. Signed envelopes reject sustained tones.
  return bands.map(band => {
    const sums = new Float64Array(frames + 1);
    for (let i = 0; i < frames; i++) sums[i + 1] = sums[i] + band[i];
    const mean = (at: number, radius: number) => {
      const from = Math.max(0, at - radius);
      const to = Math.min(frames, at + radius + 1);
      return (sums[to] - sums[from]) / (to - from);
    };
    return band.map((_, i) => mean(i, 1) - mean(i, 12));
  });
}
