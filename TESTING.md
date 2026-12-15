# Cadence verification

## Desktop checks

Install Node 24, pnpm 11 and Google Chrome. Run `pnpm install --node-linker=hoisted --frozen-lockfile` and then `pnpm verify` from a clean checkout. The browser suite uses isolated Chrome profiles and temporary servers on 127.0.0.1. No personal library is required.

| Command | Checks |
| --- | --- |
| `pnpm typecheck` | Strict TypeScript checks on project and event models, analysis results, section editing and IndexedDB |
| `pnpm lint` | ESLint on JavaScript source, tests and build scripts |
| `pnpm test` | Node tests covering keys, inversion bass notes, intervals, transposition, loop boundaries, scheduling, archive checksums, score ties, migration and recovery |
| `pnpm build` | Production bundle and generated offline cache |
| `pnpm test:browser` | Chrome checks against the current build in dist |
| `node tests/browser/release.mjs --screenshots` | Refresh the five README captures from a fresh library |
| `node tests/browser/soak.mjs` | One hour of repeating playback with a per-minute transport and retained heap check |
| `pnpm test:android` | Sync the app, run JVM unit tests and Android instrumentation on a connected emulator or tablet |

The automated browser scenarios exercise all five tabs at 800 × 1280, 1280 × 800, 1600 × 1000, 1366 × 768, 1920 × 1080, 768 × 1024 and 1024 × 768. The startup measurement runs from navigation to the first visible song in a fresh browser context. For the desktop target, compare that time with 3000 ms.

### What each browser script checks

- **tablet** creates all four tracks with touch, reloads the project, restores both archive formats, deletes and recovers a project.
- **train-check** reloads offline, visits the 16 exercise screens, checks a persisted result, edits notation, validates file signatures for all six exports and records simulated MIDI and touchscreen input.
- **study-check** uses the local test signals under `tests/fixtures` to exercise MP3, WAV and AAC-in-MP4 analysis, video links, corrections, section markers and restoration. The fixtures test the import path. Real-world transcription accuracy requires separate reference material.
- **roundtrip** imports MIDI and MusicXML generated from the bundled traditional study, rejects an invalid score, saves a goal, tests ear training, transposition, undo, redo and version restoration.
- **bridge-check** simulates Android text sharing and outbound intents in Chrome.
- **release** checks layout widths, transport availability, earlier edit recovery and draft persistence across reloads.

The soak script forces a Chrome garbage collection each minute before measuring used JS heap. It checks playback movement, two loop handles, page errors and a maximum increase of 10 MiB between minutes 5 and 60. Inspect the samples for a sustained upward trend. Measurements exclude native audio memory, GPU memory and Android process memory.

## Native release checklist

Use the [Android guide](ANDROID.md) for the SDK setup, signing key and build commands. Test with Android 10 and a recent Android tablet image. Ensure the emulator has an up-to-date WebView. Use a physical device for USB timing and sound.

1. Install the signed APK and launch in airplane mode. Measure launch to interactive song view. The tablet target is below five seconds.
2. Switch orientation in each workspace. Check the bottom controls, scrolling, pinch zoom, multi-key input and note resizing.
3. Connect a USB keyboard. Record chords with different velocities, unplug during a held note, reconnect and verify timing, note release and the hand split.
4. Import a file using the Android document picker. Cancel an import, resume after backgrounding and verify that audio focus loss pauses playback.
5. Share a YouTube link to Cadence. Attach a local file. After a restart, check the waveform, corrections, arrangement and practice goal.
6. Export a project and a library backup. Restore each on desktop and on the tablet. Test a damaged archive against a populated library.
7. Install a higher-version APK signed with the same key over the existing app. Check every saved project, recording, practice result and preset.

Document device model, OS and WebView versions, application version and any failed steps in the release report. A simulator-only pass leaves physical hardware results pending.
