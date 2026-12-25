/** Three decoded tracks and their editable results, held only for this session. */
export class SessionCache<T> {
  private tracks = new Map<string, T>();
  get(key: string): T | undefined {
    const track = this.tracks.get(key);
    if (track !== undefined) { this.tracks.delete(key); this.tracks.set(key, track); }
    return track;
  }
  set(key: string, track: T): void {
    this.tracks.delete(key); this.tracks.set(key, track);
    if (this.tracks.size > 3) this.tracks.delete(this.tracks.keys().next().value!);
  }
  entries(): [string, T][] { return [...this.tracks.entries()].reverse(); }
}
