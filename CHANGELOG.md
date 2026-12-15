# Changelog

## 1.0.0 — Release candidate

### Library and recovery

- Migrated the original browser library to a versioned project store. Existing projects, attached recordings, progress, patterns and deleted items are carried forward in a single database upgrade.
- Added a save indicator, retry action, storage estimates and a warning when the browser reports at least 85% usage.
- Added ten automatic recovery snapshots per project, a preview and restore-as-copy workflow, trash cleanup and checkpoints for interrupted recordings.
- Added detection of stale edits from another open tab.

### Practice, playback and editing

- Fixed fourth-inversion bass placement in ninth chords and added fourth inversion to chord editing.
- Kept the transport outside the scrolling workspace and increased touch target sizes. Updating live note highlights no longer recreates the whole keyboard or adds duplicate loop controls.
- Fixed partial-bar duplication, clipped notes at loop boundaries and kept restored arrangements on whole bars.
- Validated transposition before applying it to the three pitched tracks. Canceling a new chord leaves the arrangement untouched.
- Improved MusicXML chord imports and rejected invalid timing values. Reduced repeated scans of long scores and MIDI files.
- Released stopped audio references, removed completed worker cancellation listeners and handled held notes on Web MIDI disconnection.

### Engineering and Android

- Organized application code under `src/` with typed models for project storage, editing and analysis.
- Added repeatable Node, Chrome and Android checks, release documentation and screenshots.
- Set the Android version name to 1.0.0 and version code to 2. Added native MIDI parser tests and an offline launch/share test. See [release status](RELEASE_REPORT.md) for outstanding hardware and packaging checks.
