# TempoMark 0.2.0

Changes since [v0.1.1](https://github.com/noosok/TempoMark/releases/tag/v0.1.1) for Windows, Linux and the [web app](https://noosok.github.io/TempoMark/).

## BPM and timing

- The analyzer checks the pulse against repeated attacks to reduce false tempo changes during fills and quiet endings.
- It can detect a new beat offset at the same BPM after a break, and follow gradual tempo changes.
- The timing table shows alignment errors in milliseconds. Use automatic correction for individual sections or all supported offsets, then undo or redo edits. Ambiguous sections are left for manual review.

## Player and editor

- A full-width waveform replaces the compact waveform. It has a time ruler, fixed height, zoom and horizontal scrolling.
- Open the arrow above the player for Tap BPM, repeat, offset locking, the beat grid and sound settings. Timing markers are locked by default.
- The optional beat grid follows the metronome subdivision. Active tools stay highlighted.
- Metronome and beat controls sit together alongside music volume and speed. Sliders have larger interaction areas.
- Shortcut recording text is easier to read in the dark theme.

## Export

- Removed automatic app branding from map metadata in `.osu`, `.ini` and `.rhm` exports.
- Timing points with the same BPM and different offsets are preserved.
