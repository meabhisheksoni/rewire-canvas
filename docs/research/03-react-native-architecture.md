# React Native Technical Architecture, Local-First DB, Google Drive & Privacy Guide

**Target Product:** Cartoonistic Canvas Habit-Rewiring App (*Rewire Canvas*)  
**Target Ecosystem:** React Native + Expo SDK 54/55 (New Architecture: JSI, Fabric, TurboModules)  
**Core Constraints:** 60fps painterly canvas UX, 100% local-first data ownership, user-owned Google Drive backup (`drive.appdata`), zero developer servers, lean APK footprint, offline <2s urge-surfing micro-games.

---

## 1. Executive Architecture Summary

| Layer | Recommended Technology | Rationale |
| :--- | :--- | :--- |
| **Framework & Build** | **Expo SDK 54 / 55 (CNG / Prebuild + Dev Builds)** | Precompiled iOS XCFrameworks (SDK 54+), mandatory New Architecture (JSI/Fabric, default in SDK 53, legacy removed in SDK 55), clean config plugins without maintaining raw `android/` & `ios/` diffs. |
| **Canvas & Shaders** | **`@shopify/react-native-skia`** | Synchronous JSI canvas rendering, SkSL `RuntimeEffect` paper-grain & watercolor shaders, `Path` `start`/`end` trim animations, zero WebView/Unity overhead. |
| **Physics & Gestures** | **`react-native-reanimated` (v4 + `react-native-worklets`) + `react-native-gesture-handler`** | UI-thread worklets driving Skia shared values at 60–120fps with zero bridge serialization. |
| **Cartoon Pet / Companion** | **Hybrid: `rive-react-native` (Primary Pet) + Skia (Canvas/Badges)** | `.riv` binary format (~KB assets) includes built-in State Machines for interactive pet emotions; Skia handles progressive canvas painting & brush FX. |
| **Local Database** | **`expo-sqlite` (WAL mode + optional SQLCipher) + `react-native-mmkv`** | Relational integrity + fast SQL queries for logs/affirmations (`expo-sqlite`), synchronous C++ key-value reads for streaks/settings/theme (`react-native-mmkv`). |
| **Cloud Backup (Zero-Server)** | **`@react-native-google-signin/google-signin` + Google Drive REST API v3 (`drive.appdata`)** | Hidden app-only folder (`appDataFolder`); `drive.appdata` is a **Non-Sensitive** OAuth scope (avoids CASA audit); zero access to user's personal Drive files. |
| **Client-Side Encryption** | **`expo-crypto` / `react-native-quick-crypto` (AES-256-GCM) + `expo-secure-store`** | Hardware-backed keys (Keystore / Secure Enclave) + optional passphrase key derivation before uploading snapshots to Google Drive. |
| **Audio Engine** | **`expo-audio` (SDK 53+ standard; replaces deprecated `expo-av`)** | Native `useAudioRecorder` for offline voice affirmations + `useAudioPlayer` with `loop = true`, background playback, and programmatic sleep fade-out timers. |
| **Micro-Games** | **Skia + Reanimated + `expo-haptics`** | Instant <2s offline launch inside the native canvas; 4 tactile urge-surfing mini-games without Unity/WebView bloat. |

---

## 2. React Native Framework & Cartoonistic Canvas Stack

### 2.1 Expo SDK (CNG / Prebuild) vs. Bare React Native CLI (2025–2026)

In the 2025–2026 React Native landscape, the **New Architecture** (Bridgeless mode, JSI, Fabric, TurboModules) is no longer optional:
- **Expo SDK 53** enabled the New Architecture by default.
- **Expo SDK 54** introduced precompiled iOS XCFrameworks (dramatically cutting iOS build times) and was the final release supporting `newArchEnabled: false`.
- **Expo SDK 55** removed the legacy bridge entirely (`newArchEnabled` flag removed).

**Recommendation: Expo SDK 54/55 with Continuous Native Generation (CNG / `npx expo prebuild`) and Custom Development Builds.**

Why Expo CNG beats both Expo Go and Bare RN CLI for this app:
1. **Expo Go is disqualified** because `@shopify/react-native-skia` (depending on version/shaders), `expo-sqlite` with `useSQLCipher: true`, `react-native-mmkv`, `rive-react-native`, and `@react-native-google-signin/google-signin` require custom native C++/Swift/Kotlin modules.
2. **Bare RN CLI adds maintenance drag** for manual Gradle/Podfile patching across RN upgrades.
3. **Expo CNG (`app.json` / `app.config.ts` plugins)** keeps `android/` and `ios/` generated artifacts deterministic and reproducible while allowing full native power (SQLCipher, `UIBackgroundModes`, Google Sign-In SHA-1 config, Skia JSI).

#### Google Cloud Shell & Constrained Dev Environment Note
When developing inside Google Cloud Shell (4.8 GB `/home` quota):
- Store `node_modules` and Metro/Gradle caches in ephemeral `/tmp` (symlinked into the workspace) to prevent `/home` disk exhaustion.
- Offload heavy Android `.apk`/`.aab` and iOS `.ipa` native builds to **EAS Build**, **GitHub Actions**, or a **4-core GitHub Codespace**, using Cloud Shell strictly for TypeScript authoring, Metro bundling, and fast local JS/TS unit tests.

---

### 2.2 Graphics, Physics & Companion Comparison

#### A. `@shopify/react-native-skia` + Reanimated v4 + Gesture Handler
- **Synchronous JSI Binding:** Skia reads Reanimated `SharedValue` and `DerivedValue` references directly in C++ on the UI thread. Animating brush strokes, paper shaders, or 40 physics bubbles never serializes JSON over a JS bridge.
- **SkSL Runtime Shaders (`Skia.RuntimeEffect.Make`):** Enables authentic watercolor paper grain, ink bleed, subtle parchment vignette, and breathing mandala glows at 60fps on mid-range Android devices.
- **Progressive Canvas Painting:** As the user builds daily streaks (✓), the background canvas evolves from raw textured paper into a richer illustrated world using layered Skia `Picture` / `Image` snapshots plus dynamic `Path` strokes—avoiding re-rendering thousands of historical vector points every frame.

#### B. Cartoon Companion Engine: `rive-react-native` vs. `lottie-react-native` vs. Skia-Native
Because the app features an engaging cartoon companion/pet (and expressive hand-drawn micro-illustrations), choosing the right character runtime impacts both **APK size** and **emotional responsiveness**:

| Criterion | `rive-react-native` | `lottie-react-native` | Skia-Native Vector Rig |
| :--- | :--- | :--- | :--- |
| **Native Binary Footprint** | +2.5 MB to 5+ MB (custom C++ vector engine) | +1 MB to 3 MB | **0 MB extra** (uses already-bundled Skia) |
| **Asset Format & Size** | `.riv` compact binary (often 20–80 KB for full character + multiple states) | `.json` (200 KB–2 MB) or `.dotlottie` zipped (70–80% smaller) | TypeScript/SVG path data |
| **State Machines & Interactivity** | **Native State Machines** (`isUrgeMode`, `streakLevel`, `isSleeping`, tap reactions, eye tracking) | Linear timeline playback (requires manual segment stitching in JS) | Custom Reanimated state machine code |
| **New Architecture (Fabric/JSI)** | Supported (Fabric + TurboModules) | Supported (Fabric + TurboModules) | Native JSI / UI-thread direct |
| **Memory Profile** | Low continuous memory for state transitions | JSON parsing spikes on mount if many views render simultaneously | Minimal; shared GPU context |
| **Art Workflow** | Dedicated visual Rive Editor (bones, meshes, blend states) | After Effects / LottieFiles export | Hand-coded paths or SVG imports |

**Architectural Verdict:**
- **Use `rive-react-native` for the Interactive Cartoon Pet** if you want a living, breathing mascot with smooth bone-rigged transitions (e.g., *Idle → Encouraged on Tap → Deep Breathing Sync → Celebrating ✓ → Comforting ✗ → Sleeping during Soundscape*) authored visually in Rive without writing hundreds of lines of inverse-kinematics code.
- **Use `@shopify/react-native-skia` for all Canvas Art, Calendar Cells, Brush-Stroke ✓/✗ Animations, Ink Effects, and Micro-Games**, and optionally for simple mascot accessories/stickers so the pet feels painted onto the same canvas.
- **Skip `lottie-react-native`** to avoid maintaining two redundant vector runtimes when Skia + Rive already cover 100% of linear and interactive vector needs.

---

### 2.3 Concrete Skia Component Patterns & Code Sketches

#### Pattern 1: SkSL Paper-Grain Canvas Shader + Hand-Drawn Brush-Stroke ✓ / ✗ Cell
Each calendar date cell renders a subtly organic parchment tile and draws a hand-painted Tick (`✓`) or gentle Reset Brush (`✗`) using Skia's `Path` `start` and `end` trim props driven on the UI thread by Reanimated.

```tsx
import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Canvas,
  RoundedRect,
  Path,
  Shader,
  Skia,
  Group,
  BlurMask,
} from '@shopify/react-native-skia';
import {
  useSharedValue,
  useDerivedValue,
  withTiming,
  withSequence,
  withSpring,
  Easing,
} from 'react-native-reanimated';

// Lightweight procedural paper-grain SkSL shader (GPU-accelerated, zero bitmap bloat)
const PAPER_GRAIN_SKSL = Skia.RuntimeEffect.Make(`
  uniform float2 u_resolution;
  uniform half4 u_baseColor;
  uniform float u_seed;

  float hash(float2 p) {
    return fract(sin(dot(p, float2(127.1, 311.7)) + u_seed) * 43758.5453123);
  }

  half4 main(float2 xy) {
    float2 uv = xy / u_resolution;
    float fineGrain = (hash(floor(xy * 0.75)) - 0.5) * 0.045;
    float fiber = sin(uv.x * 42.0 + hash(float2(uv.y, 1.0)) * 2.0) * 0.008;
    half3 col = u_baseColor.rgb + fineGrain + fiber;
    return half4(clamp(col, 0.0, 1.0), u_baseColor.a);
  }
`)!;

// Organic, slightly asymmetric hand-drawn brush paths in a 48x48 cell coordinate space
const TICK_SVG = 'M 11 25 C 15 29, 18 34, 21 36 C 25 27, 32 17, 39 11';
const CROSS_STROKE_1 = 'M 13 13 C 20 20, 28 28, 36 35';
const CROSS_STROKE_2 = 'M 35 12 C 28 20, 20 28, 12 36';

type DayStatus = 'empty' | 'tick' | 'cross';

interface PainterlyCalendarCellProps {
  dayNumber: number;
  status: DayStatus;
  seed?: number;
  onToggle: () => void;
}

export function PainterlyCalendarCell({
  dayNumber,
  status,
  seed = 1,
  onToggle,
}: PainterlyCalendarCellProps) {
  const stroke1Progress = useSharedValue(status === 'empty' ? 0 : 1);
  const stroke2Progress = useSharedValue(status === 'cross' ? 1 : 0);
  const cellScale = useSharedValue(1);

  const tickPath = useMemo(() => Skia.Path.MakeFromSVGString(TICK_SVG)!, []);
  const crossPath1 = useMemo(() => Skia.Path.MakeFromSVGString(CROSS_STROKE_1)!, []);
  const crossPath2 = useMemo(() => Skia.Path.MakeFromSVGString(CROSS_STROKE_2)!, []);

  useEffect(() => {
    // Tactile canvas press bounce
    cellScale.value = withSequence(
      withTiming(0.93, { duration: 70 }),
      withSpring(1, { damping: 12, stiffness: 220 })
    );

    if (status === 'empty') {
      stroke1Progress.value = withTiming(0, { duration: 180 });
      stroke2Progress.value = withTiming(0, { duration: 180 });
    } else if (status === 'tick') {
      stroke2Progress.value = 0;
      stroke1Progress.value = 0;
      stroke1Progress.value = withTiming(1, {
        duration: 380,
        easing: Easing.out(Easing.cubic),
      });
    } else if (status === 'cross') {
      stroke1Progress.value = 0;
      stroke2Progress.value = 0;
      stroke1Progress.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
      stroke2Progress.value = withSequence(
        withTiming(0, { duration: 160 }),
        withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) })
      );
    }
  }, [status, cellScale, stroke1Progress, stroke2Progress]);

  const shaderUniforms = useDerivedValue(() => ({
    u_resolution: [48, 48],
    u_baseColor:
      status === 'tick'
        ? [0.91, 0.96, 0.90, 1.0] // Soft sage parchment tint
        : status === 'cross'
        ? [0.98, 0.92, 0.90, 1.0] // Warm terracotta wash
        : [0.97, 0.95, 0.90, 1.0], // Raw cream paper
    u_seed: seed,
  }));

  const transform = useDerivedValue(() => [{ scale: cellScale.value }]);

  return (
    <Pressable onPress={onToggle} style={styles.cellWrapper} accessibilityRole="button">
      <Canvas style={styles.canvas}>
        <Group transform={transform} origin={{ x: 24, y: 24 }}>
          <RoundedRect x={2} y={2} width={44} height={44} r={12}>
            <Shader source={PAPER_GRAIN_SKSL} uniforms={shaderUniforms} />
          </RoundedRect>

          {/* Hand-inked border */}
          <RoundedRect
            x={2}
            y={2}
            width={44}
            height={44}
            r={12}
            style="stroke"
            strokeWidth={1.6}
            color="#3D352E"
          />

          {status === 'tick' && (
            <Group>
              {/* Subtle watercolor ink halo */}
              <Path
                path={tickPath}
                style="stroke"
                strokeWidth={7}
                strokeCap="round"
                strokeJoin="round"
                color="rgba(46, 139, 87, 0.22)"
                start={0}
                end={stroke1Progress}
              >
                <BlurMask blur={2.5} style="normal" />
              </Path>
              {/* Primary brush stroke */}
              <Path
                path={tickPath}
                style="stroke"
                strokeWidth={4.2}
                strokeCap="round"
                strokeJoin="round"
                color="#2E7D4F"
                start={0}
                end={stroke1Progress}
              />
            </Group>
          )}

          {status === 'cross' && (
            <Group>
              <Path
                path={crossPath1}
                style="stroke"
                strokeWidth={3.8}
                strokeCap="round"
                color="#C85A48"
                start={0}
                end={stroke1Progress}
              />
              <Path
                path={crossPath2}
                style="stroke"
                strokeWidth={3.8}
                strokeCap="round"
                color="#C85A48"
                start={0}
                end={stroke2Progress}
              />
            </Group>
          )}
        </Group>
      </Canvas>
      <View style={styles.dayLabelContainer} pointerEvents="none">
        <Text style={styles.dayLabel}>{dayNumber}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cellWrapper: { width: 48, height: 56, alignItems: 'center' },
  canvas: { width: 48, height: 48 },
  dayLabelContainer: { marginTop: -4 },
  dayLabel: { fontSize: 11, fontWeight: '700', color: '#3D352E' },
});
```

#### Pattern 2: Progressive Streak Canvas Caching
To keep the user's evolving "Rewire World Canvas" at 60fps even after 365+ days of painted elements:
- Maintain a **cached offscreen Skia `Image` snapshot** (`Skia.Surface.MakeOffscreen(w, h)`) of all unlocked landscape layers (sky wash, painted trees, blooming flowers, companion house) updated **only** when a day status changes or a new streak milestone unlocks.
- Render the live `Canvas` with:
  1. Cached world `Image` (1 draw call),
  2. Animated foreground paper shader / floating fireflies (`RuntimeEffect`),
  3. Active Rive or Skia companion character overlay.

---

## 3. Local-First Database & Zero-Server Google Drive Sync

### 3.1 Storage Engine Evaluation

| Criterion | `expo-sqlite` (WAL + SQLCipher) | `react-native-mmkv` | WatermelonDB |
| :--- | :--- | :--- | :--- |
| **Data Model** | Relational SQL (great with Drizzle ORM or typed DAO) | Synchronous C++ Key-Value store | Lazy-loaded ORM over SQLite |
| **Query & Analytics Power** | Full SQL (`GROUP BY`, calendar month ranges, streak window functions) | None (manual JS array scans) | Good relational queries, steeper model boilerplate |
| **Encryption at Rest** | **SQLCipher** (`useSQLCipher: true` + `PRAGMA key`) | Native AES encryption per MMKV instance | No out-of-the-box SQLCipher support |
| **Concurrency** | **WAL mode** (`PRAGMA journal_mode = 'wal'`) prevents lockups during backup export | Single-instance synchronous locks | Inherits SQLite adapter |
| **Bloat & Maintenance** | First-party Expo module; minimal native friction | Tiny C++ JSI module; ultra-fast | Heavier adapter setup; extra sync protocol assumptions |

**Recommendation: Dual-Engine Local Architecture (`expo-sqlite` + `react-native-mmkv`)**
1. **`expo-sqlite` (WAL + SQLCipher)** stores all structured, historical, and syncable user records (habits, calendar logs, affirmations, voice memo metadata, canvas unlocks, tombstones).
2. **`react-native-mmkv`** stores ultra-fast UI state, current streak cache (so the home screen renders instantaneously on cold launch before SQLite hydrates), active soundscape preferences, and sync cursor metadata.

#### `app.json` Configuration for Encrypted `expo-sqlite`
```json
{
  "expo": {
    "plugins": [
      [
        "expo-sqlite",
        {
          "useSQLCipher": true
        }
      ]
    ]
  }
}
```
> **Initialization invariant:** Immediately execute `PRAGMA key = '<device-keystore-secret>';` and `PRAGMA journal_mode = 'wal';` right after `SQLite.openDatabaseAsync('rewire.db')` before touching any table. Generate the 256-bit DB key once on first launch and store it in `expo-secure-store` (iOS Keychain / Secure Enclave, Android Keystore).

---

### 3.2 Clean, Low-Bloat Local SQLite Schema

Designed specifically for **offline-first correctness**, **calendar ✓/✗ rendering**, and **conflict-free Google Drive incremental sync**:

```sql
-- 1. Habits / Addiction Tracks (e.g., Porn-free, Procrastination, Smoking)
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY NOT NULL,              -- UUIDv4
  title TEXT NOT NULL,
  category TEXT NOT NULL,                  -- 'porn' | 'procrastination' | 'smoking' | 'custom'
  color_hex TEXT NOT NULL DEFAULT '#2E7D4F',
  icon_key TEXT NOT NULL DEFAULT 'leaf',
  target_days INTEGER NOT NULL DEFAULT 90,
  is_archived INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,             -- Epoch ms (UTC)
  deleted_at INTEGER                       -- Tombstone for sync
);

-- 2. Daily Calendar Logs (Tick ✓ / Cross ✗ under every date)
CREATE TABLE IF NOT EXISTS daily_logs (
  id TEXT PRIMARY KEY NOT NULL,              -- Composite or UUID: `${habit_id}_${log_date}`
  habit_id TEXT NOT NULL REFERENCES habits(id),
  log_date TEXT NOT NULL,                  -- ISO 'YYYY-MM-DD' in user's local calendar day
  status TEXT NOT NULL CHECK (status IN ('tick', 'cross')),
  urge_intensity INTEGER DEFAULT 0,        -- 0..5 optional reflection
  trigger_tag TEXT,                        -- e.g., 'boredom', 'stress', 'late_night'
  note TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE(habit_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_logs_month ON daily_logs(habit_id, log_date);

-- 3. Personal Affirmations Vault (Text + Linked Voice Memo)
CREATE TABLE IF NOT EXISTS affirmations (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),     -- NULL = global affirmation
  text_content TEXT NOT NULL,
  audio_file_name TEXT,                    -- Relative file inside sandbox /affirmations/
  audio_duration_ms INTEGER DEFAULT 0,
  is_pinned_for_sos INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

-- 4. Pet & Progressive Canvas State
CREATE TABLE IF NOT EXISTS companion_state (
  id TEXT PRIMARY KEY NOT NULL DEFAULT 'primary',
  pet_name TEXT NOT NULL DEFAULT 'Pip',
  species TEXT NOT NULL DEFAULT 'fox_brush',
  xp INTEGER NOT NULL DEFAULT 0,
  mood_state TEXT NOT NULL DEFAULT 'calm',
  unlocked_brushes_json TEXT NOT NULL DEFAULT '["charcoal","sage_ink"]',
  canvas_seed INTEGER NOT NULL DEFAULT 42,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

-- 5. Urge-Surfing Session History (For user insight only, local-first)
CREATE TABLE IF NOT EXISTS urge_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),
  tool_used TEXT NOT NULL,                 -- 'breath_canvas' | 'bubble_pop' | 'ink_doodle' | 'dot_dash' | 'sos_affirmation'
  duration_sec INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('surfed', 'relapsed', 'paused')),
  created_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

-- 6. Sync Outbox / Watermark Tracking
CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
```

---

### 3.3 Zero-Server Google Drive Backup Engine (`drive.appdata`)

#### Why `drive.appdata` is the Ideal Zero-Server Primitive
- **Scope:** `https://www.googleapis.com/auth/drive.appdata`
- **Isolation:** Files live in a hidden `appDataFolder` inside the user's own Google Drive quota. Users cannot accidentally rename, move, or corrupt JSON/SQLite blobs in their visible "My Drive", and the app has **zero permission** to read or list any of the user's personal Google Drive documents or photos.
- **OAuth Verification Advantage:** Google classifies `drive.appdata` as a **Non-Sensitive scope** (unlike `auth/drive` which is Restricted). This means **no annual CASA third-party security audit** is required—only lightweight **Google OAuth Brand Verification** to remove the "Unverified App" warning and display the app's name/logo on consent.

#### Client-Side Encryption (Zero-Knowledge Even Against Cloud Storage)
Before any snapshot leaves the device:
1. Serialize incremental changes (or full compact JSON snapshot + binary `.m4a` voice memos) into a canonical payload.
2. Derive or retrieve a 256-bit AES key:
   - **Mode A (Seamless Device-Keyed):** Random 256-bit backup key stored in `expo-secure-store` (synced via OS keychain if enabled by user) for frictionless auto-restore on same-ecosystem upgrades.
   - **Mode B (Zero-Knowledge Recovery Passphrase — Recommended for sensitive addiction logs):** Derive the 256-bit key via `PBKDF2-SHA256` (100,000+ iterations via `react-native-quick-crypto`) from a user-chosen recovery phrase + random 16-byte salt stored in the unencrypted envelope header. Even if someone inspects the user's Drive appData blob, habit logs and voice memos remain encrypted with `AES-256-GCM` (12-byte random IV + 16-byte auth tag).

#### Incremental Backup & Conflict Resolution Protocol
Rather than blindly overwriting a single SQLite binary (which causes silent data loss if a user opens the app on two devices offline):

1. **Envelope Structure in `appDataFolder`:**
   - `rewire_manifest.json` — Lightweight index listing `{ schemaVersion, lastSyncEpoch, headRevision, deviceId, encryptionSalt, snapshots: [...] }`.
   - `rewire_snapshot_v1.enc` — AES-256-GCM encrypted JSON bundle of all non-deleted rows + tombstones (`deleted_at IS NOT NULL` retained for 90 days so deletions propagate cleanly).
   - `memo_<id>.m4a.enc` — Individually encrypted voice affirmation blobs uploaded **only once** (immutable by `affirmation.id` + hash) to avoid re-uploading megabytes of audio on every daily check-in!
2. **Deterministic Conflict Resolution (Two-Device Merge):**
   - Download `rewire_manifest.json` + `rewire_snapshot_v1.enc` via Google Drive REST API v3 (`GET /drive/v3/files?spaces=appDataFolder`).
   - Decrypt and merge **record-by-record** into local SQLite inside a single transaction (`BEGIN IMMEDIATE ... COMMIT`):
     - Compare `incoming.revision` vs `local.revision`; if equal, compare `incoming.updated_at` vs `local.updated_at` (Last-Write-Wins), breaking exact millisecond ties deterministically by lexicographical `device_id`.
     - Tombstones (`deleted_at`) win over older revisions so deleted habits/logs stay deleted across devices.
   - Increment `local_sync_revision` only when local rows are dirty, re-encrypt the merged snapshot, and `PATCH` (`uploadType=multipart`) the existing file ID in `appDataFolder`.
3. **Pure `fetch` REST Client (Zero Extra Native Wrapper Bloat):**
   - Use `@react-native-google-signin/google-signin` solely for OAuth (`GoogleSignin.configure({ scopes: ['https://www.googleapis.com/auth/drive.appdata'] })` + `getTokens()`).
   - Call `https://www.googleapis.com/drive/v3/files` and `https://www.googleapis.com/upload/drive/v3/files` directly via standard `fetch`, avoiding abandoned third-party Drive wrapper packages.

---

### 3.4 Explicit Proof of "Zero Developer Server"

To make an ironclad, legally verifiable claim that no developer server ever receives user habit or addiction data:
1. **Zero Backend Infrastructure:** No custom API servers, no user accounts/auth databases hosted by the developer, no cloud functions processing logs.
2. **Zero Behavioral Analytics / Telemetry SDKs:** Do **not** bundle Firebase Analytics, Mixpanel, Amplitude, PostHog, or Sentry auto-breadcrumbs in the app. Even anonymous event names like `urge_relapse_logged` or `porn_habit_created` would invalidate a strict "Data Not Collected" promise.
3. **Network Allowlist:** The app's outbound network calls are strictly limited to:
   - Google OAuth & Google Drive `appDataFolder` API (`oauth2.googleapis.com`, `www.googleapis.com/drive/v3/...`, `www.googleapis.com/upload/drive/v3/...`) **only when the user explicitly enables Google Drive Backup**.
   - Optional OS store billing APIs (if premium art/sound packs exist via RevenueCat/StoreKit/Play Billing without attaching habit metadata).
4. **Store Privacy Declarations:**
   - **Apple App Store Privacy Nutrition Label:** Qualifies for **"Data Not Collected"** because local SQLite stays on-device and user-initiated backups go directly from the device to the user's own personal Google Drive `appDataFolder` without transiting any developer-controlled server.
   - **Google Play Data Safety:** Accurately disclose that the app connects to the user's Google Drive (`drive.appdata`) solely for user-initiated encrypted backup/restore, that **zero data is transmitted to developer servers**, and **zero data is shared with third parties**.

---

## 4. Audio Engine (Affirmations, Magical Chimes & Sleep Soundscapes)

### 4.1 `expo-audio` vs. `expo-av` vs. `react-native-track-player`

| Capability | `expo-audio` (SDK 53/54+ Standard) | `expo-av` (Legacy) | `react-native-track-player` (RNTP) |
| :--- | :--- | :--- | :--- |
| **Status** | Active first-party Expo module | **Deprecated in SDK 53; slated for removal** | Active third-party native service |
| **Voice Recording (Affirmations)** | ✅ Built-in (`useAudioRecorder`) | Legacy (`Audio.Recording`) | ❌ Not supported (playback only) |
| **Seamless Looping** | ✅ `player.loop = true` | `isLooping: true` | ✅ Track/Queue repeat modes |
| **Background Playback** | ✅ `enableBackgroundPlayback: true` + `setAudioModeAsync` | `staysActiveInBackground` | ✅ Dedicated headless service + lock-screen queue |
| **Volume / Fade-Out Timer** | ✅ Direct `player.volume` control (0.0–1.0) | `setVolumeAsync` | ✅ `TrackPlayer.setVolume` |
| **Native Complexity** | Low (CNG plugin in `app.json`) | Low (deprecated) | High (headless playback service registration, New Arch version alignment) |

**Recommendation: Use `expo-audio` across the entire app.**
- Avoid `expo-av` completely on new projects targeting SDK 54/55.
- `expo-audio` handles **all three** audio pillars cleanly in one unified module:
  1. **Offline Voice Affirmation Studio:** `useAudioRecorder(RecordingPresets.HIGH_QUALITY)` writes `.m4a` files directly into `FileSystem.documentDirectory + 'affirmations/'`, playable instantly offline via `useAudioPlayer`.
  2. **Magical Reward & Tactile Sounds:** Preload short (<1s) chime/brush-swish stingers in memory for zero-latency playback on ✓ completion and micro-game pops.
  3. **Sleep Soundscapes + Fade-Out Timer:** Configure `enableBackgroundPlayback: true` in the `expo-audio` config plugin and `UIBackgroundModes: ["audio"]` on iOS. Run a countdown timer that smoothly steps `player.volume` down over the final 30–60 seconds before calling `player.pause()`.
  *(Only introduce `react-native-track-player` in a future phase if you add multi-track sleep playlists requiring full iOS/Android lock-screen next/previous queue scrubbing.)*

### 4.2 Lean APK Asset Bundling Strategy

To prevent audio assets from inflating the base APK/IPA past 30 MB:
1. **Use AAC (`.m4a` at 64–96 kbps) or Opus (`.ogg`)** instead of `.wav` or high-bitrate `.mp3`. A seamless 30-second rain/forest loop at 64 kbps AAC is only **~240 KB**.
2. **Seamless Crossfade Loops (20–40s stems):** Author 20–40 second crossfaded ambient stems (rain, brown noise, fireplace, forest night, Tibetan bowl drone) rather than 10-minute static tracks—yielding 90% storage savings with zero perceptible seam.
3. **Multi-Layer Sound Mixing:** Run 2–3 lightweight `useAudioPlayer` instances concurrently (e.g., Rain 60% + Fireplace 40% + Optional User Voice Affirmation Loop at low subliminal volume) so users can mix dozens of custom soundscapes from just **6–8 bundled core stems (~2–3 MB total)**.
4. **Tiered Delivery:** Bundle core chimes + 4 essential sleep stems inside the app binary (works 100% offline immediately after install); optionally allow downloading extra thematic packs on demand into local `documentDirectory`.

---

## 5. Urge-Surfing Micro-Games Architecture (<2s Offline Launch)

Because cravings peak and subside within minutes, every micro-game must launch in **<2 seconds** with zero network calls, zero WebView warm-up, and zero Unity binary overhead (~20–40 MB saved). All four games share a single **Skia `Canvas` + Reanimated v4 Worklet + `expo-haptics`** engine.

### Game 1: **Breath Canvas** (4-7-8 Breathing Mandala)
- **Mechanic:** User holds/breathes with an expanding watercolor mandala. Inhale (4s) expands layered translucent petals + soft haptic ramp; Hold (7s) shimmers gold particles via SkSL shader; Exhale (8s) paints permanent calm brush rings onto the session canvas.
- **Tech:** `withTiming` phase machine in Reanimated + `Skia.RuntimeEffect` radial glow + `Haptics.impactAsync(Light/Medium)` at phase transitions.

### Game 2: **Pop the Urge Bubbles** (Tactile Physics Release)
- **Mechanic:** 15–25 floating translucent ink-bubbles labeled with gentle prompts or blank calm spheres drift upward. Dragging or tapping pops them with an ink-splatter particle burst + pitched chime + crisp haptic pop.
- **Tech:** Store bubble positions/radii/velocities inside a single Reanimated `useSharedValue<Bubble[]>([])` array updated via `useFrameCallback` on the UI thread; draw with Skia `Circle` + `RadialGradient` + `Picture` or imperative `SkCanvas` drawing inside `usePicture` / `Group`—guaranteed 60fps.

### Game 3: **Ink Flow Doodle** (60-Second Calm Finger-Painting)
- **Mechanic:** Zero-judgment finger-painting pad with selectable watercolor/charcoal brushes and optional gentle fade (strokes slowly dissolve into the paper over 15 seconds, symbolizing thoughts passing—or user can tap "Keep Art" to save a PNG snapshot).
- **Tech:** `Gesture.Pan()` captures touch points on the UI thread into mutable Skia `Path` objects (`path.quadTo` smoothing) with `BlurMask` watercolor bleed; `canvasRef.current?.makeImageSnapshot()` exports optional keepsakes locally.

### Game 4: **Focus Dot Dash** (Rapid Attention Redirect)
- **Mechanic:** Designed for acute high-urge moments (doomscrolling/porn/smoking cue) when slow breathing feels too passive. Painted glowing targets appear on the canvas for shrinking time windows (1.8s → 0.7s); tapping them paints a connected constellation across the paper while redirecting prefrontal focus for 45 seconds.
- **Tech:** UI-thread timer + Reanimated target scale/opacity + `Gesture.Tap()` hit-testing against target `(x, y, r)` coordinates + Skia `Line`/`Path` constellation trail + combo chime pitch shift.

---

## 6. Privacy Policy, Terms & Compliance Architecture

To ensure the Privacy Policy and Terms of Service are 100% truthful, auditable, and store-compliant:

### 6.1 Architectural Invariants (Engineering Checklist)
1. **Zero Server Storage Guarantee:** No developer-operated REST/GraphQL/WebSocket backend receives `habits`, `daily_logs`, `affirmations`, `voice_memos`, or `urge_sessions`.
2. **Encryption Invariant:**
   - At rest on device: SQLite encrypted via **SQLCipher** (`PRAGMA key` from hardware Keystore/Secure Enclave).
   - In transit & in user's Google Drive: **AES-256-GCM** encrypted payload inside `appDataFolder` (`drive.appdata` scope only).
3. **Zero Silent Tracking:** No ad SDKs, no third-party behavioral analytics, no IDFA/AAID collection.
4. **Explicit User Consent for Drive Sync:** Google Sign-In is 100% optional; the app functions fully offline indefinitely without ever connecting a Google account.
5. **One-Tap Data Portability & Nuke Switch:**
   - **Local JSON/Encrypted Export:** Users can export or delete all local SQLite data + voice memos instantaneously.
   - **Cloud Revoke & Purge:** In-app button deletes files inside `appDataFolder` (`DELETE /drive/v3/files/{fileId}`) and calls `GoogleSignin.revokeAccess()`.

### 6.2 Legal & Store Compliance Mapping
- **Privacy Policy Plain-English Statement (Backed by Architecture):**
  > *"Your habit logs, personal affirmations, voice recordings, and urge-surfing sessions are stored exclusively on your device inside an encrypted local database. If you optionally enable Backup, your encrypted snapshot is uploaded directly from your device to your own private Google Drive App Data folder (`drive.appdata`), which only this app can access and which we, the developers, can never view, access, or store on any server."*
- **Medical / Wellness Disclaimer (Terms of Service):** Clarify that the app is a self-directed habit-tracking and mindfulness tool, not a substitute for licensed medical, psychiatric, or clinical addiction treatment.
- **App Store & Play Store Pre-Launch Gates:**
  - Complete **Google OAuth Brand Verification** for `drive.appdata` (no CASA audit needed since `drive.appdata` is non-sensitive).
  - Submit **Apple Privacy Nutrition Label** as **Data Not Collected** (verify zero hidden telemetry inside third-party npm dependencies).
  - Submit **Google Play Data Safety** reflecting encrypted user-controlled backup to personal Google Drive with zero developer server collection or third-party sharing.
