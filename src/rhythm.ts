export const frameRate = 200;

export function similarity(envelope: Float64Array, start: number, end: number, lag: number): number {
  let cross = 0;
  let left = 0;
  let right = 0;
  for (let i = start + lag; i < end; i++) {
    const a = envelope[i];
    const b = envelope[i - lag];
    cross += a * b;
    left += a * a;
    right += b * b;
  }
  return left && right ? cross / Math.sqrt(left * right) : 0;
}
