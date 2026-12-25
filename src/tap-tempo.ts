export class TapTempo {
  private taps: number[] = [];

  reset(): void { this.taps = []; }

  tap(milliseconds: number): number | undefined {
    if (!Number.isFinite(milliseconds)) return;
    const previous = this.taps.at(-1);
    if (previous !== undefined && milliseconds - previous < 80) return;
    if (previous !== undefined && milliseconds - previous > 3000) this.reset();
    this.taps.push(milliseconds);
    if (this.taps.length > 9) this.taps.shift();
    if (this.taps.length < 2) return;
    const interval = (milliseconds - this.taps[0]) / (this.taps.length - 1);
    return Math.round(6000000 / interval) / 100;
  }
}
