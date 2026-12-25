# TempoMark

Detect tempo changes, line up beats, and export timing maps for rhythm games. TempoMark works in your browser and on Windows and Linux. It processes audio on your device.

[Open the web app](https://noosok.github.io/TempoMark/) · [Download for Windows or Linux](https://github.com/noosok/TempoMark/releases/latest) · [What's new in v0.2.0](CHANGELOG.md)

## Check a track in three steps

1. **Load a track.** Drop a WAV, MP3, FLAC, or OGG file into the app. TempoMark estimates the main BPM and lists the tempo sections.
2. **Check the beat.** Turn on the metronome. Open the arrow above the player and enable **Beat grid**. Zoom in with Ctrl + mouse wheel to compare the grid with the waveform.
3. **Adjust and export.** Use **Auto offset** for sections with consistent timing errors. For manual edits, unlock **Offsets** and drag a red marker or type a value in the table. Export the result as `.osu`, `.ini`, or `.rhm`.

## Reading the timing table

The colored indicators show the estimated distance between detected hits and the beat grid.

| Indicator | Timing error |
| --- | --- |
| Green | 0–8 ms |
| Yellow | 9–20 ms |
| Red | Over 20 ms |
| Dash | Too little evidence for a reliable estimate |

The **≈** symbol marks an estimate based on one nearby hit. Click a value marked **↗** to apply its suggested correction.

A red indicator calls for a closer listen. TempoMark only offers a correction when several beats support a consistent shift. You can apply an individual suggestion or correct all eligible sections. Press Ctrl+Z to undo.

## More tools

- Tap along to estimate the BPM or repeat playback from a saved position.
- Adjust the metronome subdivision, click volume, music volume, and playback speed independently.
- Switch between the three most recent tracks without losing edits or undo history during the session.
- Shape playback with a 10-band equalizer, preamp, and presets.
- Customize keyboard shortcuts, interface size, and language. English is the default.

## Download

Get the ready-to-run builds from [GitHub Releases](https://github.com/noosok/TempoMark/releases/latest). Choose the archive for your system:

| System | Archive |
| --- | --- |
| Windows x64 | `TempoMark-0.2.0-windows-x64.zip` |
| Linux x64 | `TempoMark-0.2.0-linux-x64.tar.gz` |

The desktop builds include their own runtime. Extract the entire archive and keep its files together.

### Download for Windows

Extract the Windows ZIP and open `TempoMark.exe`. This build is unsigned.

### Download for Linux

Extract the Linux archive, then run `tempomark` from the extracted folder:

```bash
tar -xzf TempoMark-0.2.0-linux-x64.tar.gz
cd TempoMark-0.2.0-linux-x64
./tempomark
```

Requires a Linux desktop with the system libraries used by Electron. This build was packaged on Windows. Playback on Linux has not been tested.

## Web app and offline use

The browser version uses the same audio analysis, timing editor, metronome, equalizer, and settings as the desktop app. It runs on computers and phones in modern browsers. Supported audio formats depend on the browser.

Open the site once with an internet connection and wait for **Ready for offline use**. The app files are then cached so the same URL can open without internet. Select music from your device. Tracks are never uploaded or included in the offline cache. Recent tracks remain available only within the current session.

Use **Install app** when offered, or your browser's **Install app / Add to Home Screen** option. Installation availability depends on the browser. Keep the site's stored data to retain offline access and settings. The website needs HTTPS or localhost. Opening `index.html` directly is not supported.

### Publish with GitHub Pages

The ready-to-publish website is in `docs/`. Upload that folder to the root of this repository, then select **Settings > Pages > Deploy from a branch > main > /docs > Save**. GitHub will show the published URL after deployment finishes.

To rebuild the website after changing source files:

```sh
npm ci
npm run build:web
```

Commit the updated `docs/` folder to publish the changes. No backend, API key, or external audio service is required.

## Run from source

Requirements: Windows or a Linux desktop and Node.js 24 with npm. An internet connection is needed for the initial dependency installation.

Download or clone the repository, open a terminal in its folder, and run:

```powershell
npm ci
npm start
```

On Windows, you can also double-click `TempoMark.cmd`. It installs dependencies when needed, builds the app, and launches it.

Electron is pinned to the tested version in `package.json` and `package-lock.json`. Use `npm ci` to install matching dependencies.

## Controls

Use the button below Settings to reopen one of the three most recent tracks in the current session.

| Action | Default control |
| --- | --- |
| Play / pause | Space |
| Enable / disable repeat from the current position | R |
| Undo | Ctrl+Z |
| Redo | Ctrl+Y or Ctrl+Shift+Z |
| Change beat subdivision | Shift + mouse wheel |
| Change music volume | Ctrl + mouse wheel |
| Change metronome volume | Alt + mouse wheel |
| Zoom the waveform | Ctrl + mouse wheel over the waveform |
| Scroll the waveform | Shift + mouse wheel over the waveform |

When repeat mode is enabled, pausing returns playback to the saved position. The cover reacts to bass in the music while the Play/Pause icon stays still.

You can reassign playback, repeat, and wheel controls in Settings. Typing in text fields keeps its normal keyboard behavior.

## Interface languages

English, Russian, Polish, German, French, Turkish, Spanish, Brazilian Portuguese, Italian, and Japanese.

Change the language under **Settings > Interface > Language**. Language, interface size, keyboard shortcuts, equalizer settings, volumes, and metronome preferences are saved locally.

## Rhythia export

The `.rhm` export creates a timing template containing the original audio, embedded cover art when available, and all current BPM changes and offsets. It contains no notes. Add them in the Rhythia editor. Timing-template imports with and without cover art and with multiple BPM points have been checked in the Windows version of Rhythia.

## Accuracy

BPM analysis is an estimate. Complex rhythms, sparse introductions, or subdivisions may be interpreted at half or double tempo. Automatic mode uses a single global multiplier to bring the main BPM into the 75–150 range.

Check beat alignment by listening with the metronome, and adjust BPM or offsets when needed. Matching the main BPM does not guarantee accurate beat offsets. First-beat detection and short tempo transitions still have limitations.

## Development

```powershell
npm run build
npm test
```

Build the ready-to-run Windows x64 ZIP or Linux x64 archive:

```powershell
npm run package:win
npm run package:linux
```

The archive is created in `release/`. The build includes the tested Electron runtime and the required production dependencies.

Tests cover synthesized audio, timing edits, undo history, exports, session caching, equalizer behavior, and interface logic.

Run the Electron interface checks in a separate test window:

```powershell
npx electron scripts/check-settings.cjs
```

Project layout:

- `src/` - audio analysis, playback, timing editing, settings, translations, and Electron integration.
- `ui/` - HTML, styles, application icon, and metronome sample.
- `tests/` - automated tests.
- `scripts/` - development utilities.

### Real-audio validation

```powershell
npm run test:audio -- path/to/manifest.json path/to/report.json
```

Each manifest entry contains `name`, `pcm` (a path relative to the manifest to mono float32 little-endian PCM), `sampleRate`, and `timings` as `[BPM, milliseconds]` pairs.

The report compares tempo sections, BPM, and offsets against the reference. A full match requires BPM within 0.1 and offsets within 30 ms. Reference timings are used only for comparison after analysis.

## Assets and attribution

Interface icons are from [Tabler Icons](https://tabler.io/icons), used under the MIT license. Its license notice is included in `ui/licenses/tabler-icons.txt`.

The application icon is stored in `ui/app-icon.png` and `ui/app-icon.ico`. To regenerate the Windows icon after replacing the PNG:

```powershell
npx electron scripts/build-icon.cjs
```

User music files, dependencies, generated builds, local Windows shortcuts, and diagnostic files are excluded from the repository through `.gitignore`.

## License

TempoMark is available under the [MIT License](LICENSE).
