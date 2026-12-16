# Cadence 1.0.0 release candidate

**16 December 2026 · Commit 046b3d1**  
Desktop verification passed. The signed Android APK is available. The 60-minute endurance check is incomplete.

## Verified on Windows

The full `pnpm verify` run exited successfully. Strict TypeScript checks, ESLint, all 33 Node tests, the production build and all six Chrome scenarios passed. Vite reported a bundle-size warning for large assets, including the notation renderer.

| Area | Observed result |
| --- | --- |
| Startup | 432 ms from navigation to visible song in a fresh Chrome context on the development PC. The target was under 3 seconds. |
| Storage | Legacy database migration, queued edits, failed transaction rollback, retry, stale-tab detection, ten revisions, corrupt archive rejection and interrupted-take recovery passed. |
| Music | All 24 keys, triads through ninths, inversion bass notes, transposition, timing and partial-loop duplication passed the automated checks. |
| Workspaces | All five workspaces opened at seven viewport sizes. Touch editing, saved progress and simulated MIDI recording passed. |
| Imports and exports | MP3, WAV and MP4 test signals, MIDI and MusicXML imports, and file signatures for all six exports passed. Full-mix transcription accuracy requires separate benchmarking. |
| Android build | Gradle produced Cadence 1.0.0, version code 2, with minimum API 29. Android's APK signature verifier passed. |
| Android smoke test | On an Android 15 virtual Pixel Tablet, the signed APK installed and opened the Study workspace in airplane mode. The playhead advanced during playback, an incoming shared link opened the reference dialog, and reinstalling the same signed APK succeeded. Android reported a 4,014 ms cold activity launch. |

The SHA-256 checksum of `Cadence.apk` is `D34C6AF3D5805CDDC93F39A2044B969FD6037AC97222910A17F1B5381C5E6A2A`. The temporary virtual tablet, system image and emulator package were removed after testing.

## Open release checks

- **Endurance.** The 16 December run was stopped on request after the minute-33 sample. All 34 samples from minute 0 through minute 33 showed playback advancing and zero page errors. Retained JavaScript heap was 3.92 MiB at minute 5 and 3.87 MiB at minute 33. The partial run is recorded in `test-results/soak.jsonl`.
- **Hardware.** Verify a version-to-version upgrade, the five-second startup target, USB MIDI disconnect and reconnect, audio timing, native storage dialogs and airplane-mode use on a physical tablet.

See [testing procedures](TESTING.md) and [Android build instructions](ANDROID.md).
