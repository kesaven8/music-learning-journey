# Cadence on Android

## Install and update

1. Use an Android 10 or newer tablet with an up-to-date Android System WebView. Copy the signed `Cadence.apk` to Downloads over USB.
2. Open the APK in Files. If Android asks, allow that file manager to install apps from this source. Select Install. You can turn the permission off again afterwards.
3. Open Cadence from the launcher. Try a bundled study in airplane mode and check playback through the tablet speakers or headphones.
4. For later releases, back up the library first, then open the newer APK and choose Update. Keep the existing installation so its private data stays available.

## Move your music

The browser and Android each have their own library. On the computer, use the same browser profile and address where you created your projects. Open **Library** and choose **Export current project** or **Back up library**. Save the file outside the app and transfer it with USB or a document provider. On the destination device choose **Library → Import project or backup**.

A `.cadence` file includes a project, versions, mix, goals and any attached recording. A `.cadencebackup` includes all active projects, saved drum patterns and tablet preferences. Recover deleted items before exporting if you want them included. Import as copies keeps both versions of matching names. Replace matching names updates those entries and retains unrelated work. A full backup also restores the saved preferences. Keep the archive intact. Allow free memory for the recordings and the archive during transfer.

## Use the tablet controls

- Tap a track to edit it. Pinch the empty grid to zoom, drag empty space to scroll, and tap a cell to add a note. Drag a note’s right edge to resize it. Use the expand icon for a full-screen editor.
- Drag the orange handles on the ruler to set a loop, then press Play. Tap Theory to collapse the explanation.
- In **Library → Tablet and audio settings**, adjust the playhead delay until it lines up with the metronome. Low resource mode shortens analysis chunks. Large files still need enough memory to decode the audio.
- Backgrounding the app pauses playback. Return to Cadence and press Play to resume. Uninstalling or clearing app storage can remove local projects.

## Build from Windows

Use Node 24, pnpm, JDK 21, Android SDK Platform 37.0, Build Tools 36.0.0 and platform tools. Set `ANDROID_HOME` to the SDK directory if it differs from the standard Windows user location. Install SDK packages and review the applicable Android SDK licenses through Android Studio or sdkmanager.

Run these commands from the project directory.

```powershell
pnpm install --node-linker=hoisted --frozen-lockfile
pnpm test:android
pnpm build:android
```

The test command requires a running emulator or connected tablet. The build synchronizes the Vite bundle into Capacitor, runs the Gradle release build, verifies the signature and writes `Cadence.apk` at the project root. Use `pnpm android:sync` to refresh assets for Android Studio. The first release build creates a signing key and password under `%USERPROFILE%\.cadence\signing`. Keep a private, encrypted backup of that folder. Retain the same application ID and key for every update. Increase versionCode and versionName in `android/app/build.gradle` and update the version in `package.json` before building a new release.

For the desktop studio, `pnpm start` listens on localhost port 4173. Use `pnpm start:lan` only when you want to serve the browser version on your network. The installed APK uses bundled assets.
