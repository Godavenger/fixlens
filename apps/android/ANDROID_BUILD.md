# Building the FixLens Android APK

The Android APK wraps the shared `@fixlens/web` production bundle via Capacitor with native rear-camera streaming, torch/flashlight control, haptics, and QR session handoff.

## Prerequisites
- JDK 17+ (`java -version`)
- Android Studio & Android SDK Platform 34+ with `ANDROID_HOME` configured

## Build Steps

1. Build the shared web bundle and initialize the Android Gradle project (one-time):
   ```bash
   npm run build:web
   npm --workspace @fixlens/android run init-android
   ```

2. Ensure these permissions are present in `apps/android/android/app/src/main/AndroidManifest.xml`:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.FLASHLIGHT" />
   <uses-permission android:name="android.permission.VIBRATE" />
   <uses-feature android:name="android.hardware.camera" android:required="false" />
   <uses-feature android:name="android.hardware.camera.flash" android:required="false" />
   ```

3. Point `apps/web/.env.local` at your deployed FastAPI URL (e.g., Railway/Render `https://...` and `wss://...`), rebuild, sync, and assemble the `.apk`:
   ```bash
   npm run build:web
   npm --workspace @fixlens/android run build-apk
   ```

4. Output APK location:
   `apps/android/android/app/build/outputs/apk/debug/app-debug.apk`
   Upload to GitHub Releases and set `VITE_GITHUB_RELEASES_URL` so judges can install directly from the FixLens Website.
