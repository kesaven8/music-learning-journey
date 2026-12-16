# Cadence Piano Studio

Cadence is an offline-capable piano practice and arrangement app for intermediate players. Study a recording, explore its key, play or record a part, then print the result. The desktop browser and Android project use the same editor and audio engine.

![Cadence showing the Greensleeves chord chart, melody timeline and live keyboard](docs/images/study.png)

[Practice guide](USER_GUIDE.md) · [Android setup](ANDROID.md) · [Test guide](TESTING.md) · [V1.0 release report](RELEASE_REPORT.md) · [Changelog](CHANGELOG.md)

## Run on a computer

Use Node.js 24, pnpm 11 and a current browser. From the project directory run these commands.

```powershell
pnpm install --node-linker=hoisted --frozen-lockfile
pnpm start
```

Open [Cadence on localhost](http://localhost:4173) in Chrome or Edge. Allow the first load to finish so the production build can cache its files. Press **Ctrl+C** in the terminal to stop serving the app.

| Command | Purpose |
| --- | --- |
| `pnpm start` | Build and serve on this computer at localhost port 4173 |
| `pnpm start:lan` | Serve on all network interfaces at port 4173 for devices that can reach the computer |
| `pnpm dev` | Run the development server with live updates on port 5173 |
| `pnpm build` | Create the browser bundle and offline asset cache in `dist/` |
| `pnpm verify` | Run type, lint, unit, integration, build and Chrome checks |
| `pnpm test:android` | Run Android unit and connected device tests |
| `pnpm android:sync` | Build and copy the web assets into the Capacitor Android project |
| `pnpm build:android` | Sync assets, assemble the release, verify the signature and copy the APK to the project root |

Use localhost or HTTPS for browser MIDI and offline caching. The LAN command serves plain HTTP. For a standalone Android 10+ installation, see the [Android setup and signing guide](ANDROID.md).

## First session

1. Choose **Library → New project**, then **Train**. The outer circle contains major keys. The inner ring shows their relative minors. Choose a key to see its seven chords.
2. Select a chord, choose a chord size and inversion, and press **Listen**. The keyboard highlights chord tones in teal and marks other scale notes in green. Use **−** and **+** to change octaves. The scale selector changes the keyboard overlay. The circle controls the harmony.
3. Choose **Add to Arrange** to place the chord at the playhead and advance. If that space is occupied, choose to append a bar or start a separate project. Continue with your own chord choices.
4. Open **Arrange**. Select a track, then tap the grid to add notes. Drag a block to move it or its right edge to resize it. Use the transport to play, loop and change tempo. **M** mutes a track and **S** solos it.
5. Return to **Train**. Use **Record take** for a standalone performance or **Record over chords** to play against a copy of your project's harmony, drums and bass. The latter starts immediately with a click at the project tempo. Play on the screen or use a connected MIDI keyboard.
6. Choose **Stop & save take**. A performance containing notes opens as a new project in **Sheet music**. The source stays in your library. Check the hand split, correct notes and export a PDF or MusicXML file.

## Workspaces

### Study

Open a bundled study or choose **Import**. MIDI and MusicXML imports read timed notation. MP3, WAV and compatible MP4 files are decoded locally. The analysis worker estimates tempo, beat positions and the predominant melody. Cadence scores chord candidates from pitch-class profiles and estimates the key. Dense mixes, changing tempo and multiple lead instruments can make the result uncertain.

**Import → YouTube** saves a video reference. Use **Attach recording** to supply a local audio or video file for analysis. The Android project also accepts shared YouTube text links. Opening the external video requires access to YouTube. Saved analysis and attached recordings remain local.

Use **Piano / Recording** to compare the transcription with the attached audio. Select a chord or melody event to correct it. The theory panel explains the current passage. **Sections** adds named markers. Drag the orange loop handles, set a comfortable tempo, and use **Practice** to save goals and notes for that range. **Ear training** hides a chord or phrase ending until you reveal it.

### Live melody pads

Use the eight pads in **Perform** to cue short melody phrases while you play chords live. In **Study**, select a passage with the loop handles or **Bars**, then choose **Save to pad**. Pick a slot, name the cue, and preview it before saving.

![Saving a named melody passage to a pad](docs/images/melody-pad-setup.png)

Set the cue tempo in **Perform**. To assign a hardware pad, open **Edit · MIDI Learn**, choose **MIDI Learn**, and strike a pad that sends a MIDI note. Use a separate MIDI channel if the pad and a piano key send the same note.

![Perform view with MIDI assignments, a 120 BPM cue tempo, and the active melody pad highlighted](docs/images/melody-pads.png)

Tap a hardware or on-screen pad to start its phrase immediately. Tap it again to restart, or select another pad to switch phrases. **Stop phrase** ends the cue while held chords keep sounding. Turn off **Monitor keys** if you use your keyboard’s own sound.

### Train and Progress

![Interactive Circle of Fifths with A minor selected, available chords and keyboard highlights](docs/images/train.png)

Select **Connect MIDI** after connecting a keyboard. Approve the browser MIDI request if prompted. The desktop uses Web MIDI. The Android project uses the first MIDI device with an output port. The app reads note-on, note-off and velocity. A take records note events and durations. WAV export synthesizes those events using Cadence's instruments.

**Ear & harmony** offers 16 exercises, including intervals, inversions, scales, harmonic functions, substitutions, transcription, timing and playing a requested chord. Choose **Listen** for audio questions. For **Timing**, tap one key per click. A hit within 100 ms counts as on time. For **Play the chord**, hold the requested notes together in any inversion. Recent results influence difficulty and the suggested skill.

**Progress** shows a 45-minute daily routine, accuracy by exercise, a streak, repertoire and practice history. Choose a task to start its timer and **Log exercise** when finished. Select a repertoire entry to mark it learned. Comfortable tempos come from saved section goals. A key turns green after at least five scored attempts with at least 80% correct. Major and minor results are tracked separately.

### Arrange

![The four-bar melody in the expanded piano roll](docs/images/arrange.png)

Chords, melody, drums and bass share one beat timeline. Choose block, broken or syncopated chord playback. Drum steps cycle through normal, accented and off. Save your own patterns for reuse. The bass editor offers 808 and sub sounds. Glide acts on overlapping 808 notes. Use **Duplicate** to extend the arrangement and **Versions** to preserve alternatives.

On desktop, Space toggles playback. In the editor use Ctrl/Cmd+C and Ctrl/Cmd+V to copy a selected event and paste at the playhead, Delete to remove it, and Ctrl/Cmd+Z or Ctrl/Cmd+Y for undo or redo. On touchscreens use two fingers to zoom on empty grid space and drag empty space to pan.

### Sheet music and export

![Rendered grand staff with playback cursor and six export options](docs/images/score.png)

Choose an eighth- or sixteenth-note grid for notation. **Edit a note or chord** changes the underlying project. For recorded takes, **Right hand from** sets the MIDI pitch dividing the two staves. Middle C is 60. Check the split and rhythm before printing, particularly for overlapping parts and expressive playing.

| Format | What it contains |
| --- | --- |
| PDF | Printable score, one rendered sheet per page |
| PNG | One image per score page |
| MusicXML | Editable grand staff with chord symbols, meter, key, durations and ties |
| MIDI | Timed notes from the audible arrangement, including drums and bass |
| WAV | Mono 44.1 kHz, 16-bit synthesized mix using track levels and mute/solo settings |
| Cadence | Editable project including attached source recording, arrangements, markers and goals |

## Storage and backups

Open **Library → Storage & recovery** to check disk usage, preview an earlier edit or restore a separate copy. Cadence keeps the ten latest automatic revisions for each project. Manual versions are managed in Arrange. During recording, Cadence checkpoints the take after the first note and every three seconds. Reopening after an interruption offers to recover the draft.

Cadence uses IndexedDB on each device. Different browser profiles, addresses and ports have separate libraries. Use **Library → Export current project** for one project or **Back up library** for all active projects, patterns, preferences and training history. Move the resulting file to the other device and choose **Import project or backup**. Restore as copies to keep both versions or replace matching names. Full backups restore preferences and training history. Recover any desired deleted projects before exporting.

## How the code fits together

Source code lives under [src](src). The app entry point connects the following modules.

- [Storage](src/storage) handles the versioned database, serialized writes, recovery and portable archives.
- [Components](src/components) render controls, the timeline, the live keyboard and the piano roll. [Arrangement](src/arrangement) handles section edits.

- `main.js` manages the active project, workspace navigation, editor, playback state and IndexedDB transactions. Projects store four arrays of events. Each event has a start and duration in beats and a MIDI pitch or drum index.
- `music.js` and `song-study.js` describe chord shapes, pitch labels, theory and the bundled traditional pieces. The syncopation study adapts the 1835 New Britain tune associated with Amazing Grace. The Greensleeves study draws on the traditional carol setting.
- `imports.js` reads scores and decodes media. `analysis.js` runs Essentia.js in a Web Worker. `audio.js` schedules playback and supplies the performance events for exports.
- `practice.js` handles the circle, exercises, piano and MIDI input, takes and progress. `score.js` builds MusicXML, renders it with OpenSheetMusicDisplay, and exports score pages, MIDI and audio.
- `archive.js` validates versioned ZIP archives and recording checksums. `studio.js` connects browser and Capacitor features. Android-specific file saving, share intents, audio focus and MIDI input live in `StudioPlugin.java`.
- `vite.config.js` generates an offline service worker for the production browser build. Android loads the bundled assets from the APK.

## Verification status

![Progress showing the 24-key mastery view, practice routine and accuracy by exercise](docs/images/progress.png)

Chrome checks cover the browser interface, file imports, export files, project restoration and simulated MIDI input. Native APK installation, real USB keyboard timing and Android file dialogs still need device verification. The Android build requires Google SDK license acceptance and the SDK packages listed in the Android guide.
