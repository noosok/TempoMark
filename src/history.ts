import type { Analysis } from './analyzer.js';

/** Independent snapshots keep in-place marker edits from changing the past. */
export class TimingHistory {
  private states: Analysis[] = [];
  private index = -1;

  reset(): void {
    this.states = [];
    this.index = -1;
  }

  record(analysis: Analysis): void {
    if (this.index >= 0 && JSON.stringify(this.states[this.index]) === JSON.stringify(analysis)) return;
    this.states.splice(this.index + 1);
    this.states.push(structuredClone(analysis));
    if (this.states.length > 101) this.states.shift();
    this.index = this.states.length - 1;
  }

  undo(): Analysis | undefined {
    if (this.index <= 0) return;
    return structuredClone(this.states[--this.index]);
  }

  redo(): Analysis | undefined {
    if (this.index + 1 >= this.states.length) return;
    return structuredClone(this.states[++this.index]);
  }
}
