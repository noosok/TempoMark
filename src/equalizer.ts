export const eqFrequencies = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const eqPresets: Record<string, { preamp: number; bands: number[] }> = {
  Flat: { preamp: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  'Bass boost': { preamp: -5, bands: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  'Treble boost': { preamp: -4, bands: [0, 0, 0, 0, 0, 1, 2, 3, 4, 5] },
  Rock: { preamp: -4, bands: [4, 3, 2, -1, -2, -1, 1, 3, 4, 4] },
  Pop: { preamp: -3, bands: [-1, 1, 3, 4, 3, 1, -1, -1, 1, 2] },
  Electronic: { preamp: -5, bands: [5, 4, 1, 0, -2, 0, 2, 1, 4, 5] },
  'R&B': { preamp: -4, bands: [2, 5, 4, 1, -2, -1, 2, 3, 3, 4] },
};
export type EqState = { enabled: boolean; preamp: number; bands: number[]; preset: string };
const gain = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.max(-12, Math.min(12, value)) : 0;
export function normalizeEq(raw: unknown): EqState {
  const value = raw as Partial<EqState> | null;
  const bands = eqFrequencies.map((_, index) => gain(value?.bands?.[index]));
  const preamp = gain(value?.preamp);
  const preset = Object.entries(eqPresets).find(([, p]) => p.preamp === preamp && p.bands.every((v, i) => v === bands[i]))?.[0] ?? 'Custom';
  return { enabled: typeof value?.enabled === 'boolean' ? value.enabled : true, preamp, bands, preset };
}

export class GraphicEqualizer {
  readonly input: GainNode;
  readonly output: BiquadFilterNode;
  readonly filters: BiquadFilterNode[];
  state: EqState;
  constructor(private context: AudioContext, saved: unknown) {
    this.state = normalizeEq(saved);
    this.input = context.createGain();
    this.filters = eqFrequencies.map(frequency => {
      const filter = context.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = Math.min(frequency, context.sampleRate * 0.475);
      filter.Q.value = 1.4;
      return filter;
    });
    let previous: AudioNode = this.input;
    for (const filter of this.filters) { previous.connect(filter); previous = filter; }
    this.output = this.filters.at(-1)!;
    this.apply();
  }
  set(patch: Partial<EqState>): void { this.state = normalizeEq({ ...this.state, ...patch }); this.apply(); }
  private apply(): void {
    this.input.gain.setTargetAtTime(this.state.enabled ? 10 ** (this.state.preamp / 20) : 1, this.context.currentTime, 0.02);
    this.filters.forEach((filter, i) => filter.gain.setTargetAtTime(this.state.enabled ? this.state.bands[i] : 0, this.context.currentTime, 0.02));
  }
}
