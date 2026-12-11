# Google Play Store & OAuth Release Runbook

> **App ID (`applicationId` / `bundleIdentifier`):** `com.rewirecanvas.app`  
> **Expo Stack:** Expo SDK 55 (`~55.0.32`) · React Native `0.83.10` · CNG Prebuild (`app/plugins/withReleaseSigning.js`)

This runbook covers production Android release signing (`.aab` / `.apk`), GitHub Actions secrets for [android-apk.yml](../../.github/workflows/android-apk.yml), and Google Cloud Console OAuth setup for optional encrypted Google Drive backup (`drive.appdata`).

---

## 1. Generate the Android Upload Keystore

Never sign Google Play releases with `debug.keystore`. Generate a dedicated PKCS12 upload keystore offline and back up both the keystore file and its passwords in a password manager (with **Play App Signing** enabled in Google Play Console):

```bash
keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore rewire-upload.keystore \
  -alias rewire-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

- Keep `rewire-upload.keystore` outside git (`*.jks`, `*.p12`, `*.key` are gitignored, and keystore credentials must never be committed).
- Record your keystore password, key alias (`rewire-upload`), and key password.

---

## 2. Configure GitHub Actions Secrets (Play Store `.aab` CI)

Encode the upload keystore as a single-line Base64 string:

```bash
# Linux
base64 -w 0 rewire-upload.keystore

# macOS
base64 -i rewire-upload.keystore | tr -d '\n'
```

In GitHub (**Settings -> Secrets and variables -> Actions -> New repository secret**), add:

| GitHub Secret | Mapped Gradle Env Var | Description |
| :--- | :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | `REWIRE_UPLOAD_STORE_FILE` (`/tmp/rewire-release.keystore`) | Base64-encoded `rewire-upload.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | `REWIRE_UPLOAD_STORE_PASSWORD` | Upload keystore store password |
| `ANDROID_KEY_ALIAS` | `REWIRE_UPLOAD_KEY_ALIAS` | Key alias (e.g. `rewire-upload`) |
| `ANDROID_KEY_PASSWORD` | `REWIRE_UPLOAD_KEY_PASSWORD` | Key password for the alias |

### CI Build Modes (`.github/workflows/android-apk.yml`)
- **`release-aab`** *(manual `workflow_dispatch`)*: Fails loudly if any of the 4 keystore secrets are missing, decodes the keystore to `/tmp/rewire-release.keystore`, builds `./gradlew bundleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,armeabi-v7a`, and uploads artifact `rewire-canvas-aab` (`rewire-canvas.aab`).
- **`release-apk`** *(default on `push` to `main` or manual dispatch)*: Uses the production upload keystore when `ANDROID_KEYSTORE_BASE64` is configured; otherwise sets `REWIRE_BUILD_ALLOW_DEBUG_SIGNING=true` so push preview APKs stay installable without committing release secrets.
- **`debug-apk`**: Builds Metro-live debug APK (`assembleDebug`).

### Local Play Store `.aab` Build
`app/plugins/withReleaseSigning.js` reads `REWIRE_UPLOAD_STORE_FILE`, `REWIRE_UPLOAD_STORE_PASSWORD`, `REWIRE_UPLOAD_KEY_ALIAS`, and `REWIRE_UPLOAD_KEY_PASSWORD` from environment variables (or Gradle properties) and blocks `bundleRelease` if `debug.keystore` is attempted:

```bash
cd app
npx expo prebuild --platform android --clean --no-install
cd android
REWIRE_UPLOAD_STORE_FILE=/secure/path/rewire-upload.keystore \
REWIRE_UPLOAD_STORE_PASSWORD="..." \
REWIRE_UPLOAD_KEY_ALIAS="rewire-upload" \
REWIRE_UPLOAD_KEY_PASSWORD="..." \
./gradlew bundleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

Output `.aab`: `app/android/app/build/outputs/bundle/release/app-release.aab`.

---

## 3. Google Cloud Console OAuth (`drive.appdata` & iOS URL Scheme)

Rewire Canvas requests **only** the non-sensitive `https://www.googleapis.com/auth/drive.appdata` scope (`appDataFolder`), storing client-side AES-256-GCM encrypted backups directly in the user's own Drive (zero developer servers).

### A. OAuth Consent Screen
1. Open **Google Cloud Console -> APIs & Services -> Google Auth platform / OAuth consent screen**.
2. Enable the **Google Drive API**.
3. Set app name to **Rewire Canvas**, add privacy policy / terms links (see `docs/legal/PRIVACY-AND-TERMS.md`), and add strictly the non-sensitive scope:
   - `https://www.googleapis.com/auth/drive.appdata`
4. Submit **Brand Verification** before public launch (no annual CASA Tier 2/3 audit is required for `drive.appdata`).

### B. Android OAuth 2.0 Client ID (No `google-services.json` Required)
1. **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID -> Android**.
2. Package name: `com.rewirecanvas.app`.
3. Add SHA-1 fingerprints:
   - Upload keystore SHA-1:
     ```bash
     keytool -list -v -keystore rewire-upload.keystore -alias rewire-upload | grep SHA1
     ```
   - **Play App Signing SHA-1** *(critical for Play Store installs)*: copy the **App signing key certificate** SHA-1 from **Google Play Console -> Test and release -> Setup -> App signing** and register an Android OAuth client ID for it as well.
4. No `google-services.json` or Firebase setup is required (`@react-native-google-signin/google-signin` autolinks on Android and configures `drive.appdata` directly at runtime).

### C. iOS OAuth 2.0 Client ID & `EXPO_PUBLIC_IOS_URL_SCHEME`
1. **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID -> iOS**.
2. Bundle ID: `com.rewirecanvas.app`.
3. Copy the **iOS URL scheme** (reversed client ID starting with `com.googleusercontent.apps.`).
4. For iOS native builds / EAS iOS builds, export `EXPO_PUBLIC_IOS_URL_SCHEME` (or set it in `app/.env` per `app/.env.example`):
   ```bash
   EXPO_PUBLIC_IOS_URL_SCHEME=com.googleusercontent.apps.<your-ios-oauth-client-id>
   ```
5. `app/app.config.ts` registers `['@react-native-google-signin/google-signin', { iosUrlScheme }]` **only** when `EXPO_PUBLIC_IOS_URL_SCHEME` starts with `com.googleusercontent.apps.`, keeping Android builds free of unused iOS schemes.
