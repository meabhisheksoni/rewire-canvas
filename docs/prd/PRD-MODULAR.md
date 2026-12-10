# Rewire Canvas — End-to-End Module-by-Module PRD & Local-First Architecture

> **Document Status:** Authoritative V1.0–V2.0 Engineering & Product Blueprint  
> **Target Product:** *Rewire Canvas* (iOS & Android via React Native + Expo SDK 54/55 New Architecture)  
> **Scale Target:** 1,000,000+ organic & creator-driven downloads  
> **Synthesized Inputs:** [Market & Reddit Research](../research/01-market-reddit-engagement.md) · [Cartoon Canvas UX](../research/02-cartoon-canvas-ux.md) · [React Native Technical Architecture](../research/03-react-native-architecture.md)

---

## 1. Product Vision, Positioning & ICP

### 1.1 Product Vision & Core Thesis

**Rewire Canvas** is a zero-server, artistic habit-rewiring and addiction-recovery studio disguised as a cozy cartoonistic sketchbook. Rather than trapping users in sterile spreadsheets, clinical rehab dashboards, or shame-inducing streak counters that reset to zero after one slip, Rewire Canvas turns daily recovery into **progressive canvas art**:

- Every day is tracked directly on an illustrated monthly calendar with a tactile **Tick (`✓`)** or **Cross (`✗`)** painted **directly underneath every date**.
- Every `✓` adds living watercolor and gouache strokes to an evolving monthly border illustration alongside **Pip**, a guilt-free cartoon Brush-Fox companion.
- Every `✗` preserves cumulative artwork and reframes the slip as **zero-shame trigger data** while maintaining the user's **Monthly Win %**.
- During acute temptation, a persistent **1-Tap SOS Urge Shield** opens the **60-Second Plasticity Window**—displaying the user's *own* text, hand-drawn doodle, and voice affirmations alongside rhythmic breath haptics, calming soundscapes, and <2s offline visuospatial micro-games.
- **Zero Developer Servers:** All logs, voice memos, doodles, and urge reflections live exclusively in an encrypted on-device SQLite+MMKV store with optional, user-controlled AES-256-GCM encrypted backup to the user's own hidden Google Drive `appDataFolder`.

### 1.2 Core Differentiation ("Four-Pillar Moat")

| Pillar | Industry Failure Mode (Empirical) | Rewire Canvas Differentiation |
|---|---|---|
| **1. Zero-Server Privacy** | Viral apps (e.g., *QUITTR*'s 2026 Firebase breach exposing 600k users / 100k minors) store sensitive logs on developer servers; *I Am Sober* & *Brainbuddy* require cloud accounts. | **0 Bytes on Developer Servers.** SQLCipher on device + optional `drive.appdata` AES-256-GCM backup + zero behavioral telemetry SDKs + discreet app icon (*"Sketchbook"*). |
| **2. Cartoonistic Painterly Canvas** | Trackers use sterile grids (*Loop*) or harsh `#000` neon dark modes; *I Am Sober* resets streaks to `0`, causing the "what-the-hell" binge spiral. | **Tactile Gouache Studio.** Cold-press cotton paper shaders, date-above / brush-stamp-below cells, 5-stage progressive border art that never erases on `✗`, and Monthly Win %. |
| **3. Guilt-Free Companion ("Pip")** | *Habitica* damages HP/party on misses; *Tamagotchi* dies; *Duolingo* guilt-trips; *Forest* kills trees. | **Warm Co-Painter.** Pip cheers `✓`, sits calmly with tea on `✗`, raises a translucent umbrella during SOS urges, sleeps during Sound Studio timers, and never dies or shames. |
| **4. 60-Second Plasticity Window** | *Loop* lacks urge tools; *Freedom*/*Opal* cost $40–$100/yr; *QUITTR*/*Brainbuddy* paywall the panic button behind $10–$15/mo subscriptions. | **Free-Forever Core Crisis Toolkit.** 1-tap SOS overlay (<1.5s render) combining personal voice/doodle affirmations, 4-4-6 haptic breathing, `expo-audio` soundscapes, and 4 Skia micro-games. |

### 1.3 Ideal Customer Profiles (ICP)

#### Persona 1: The Dopamine-Loop Breaker (Porn / PMO + Doomscrolling)
- **Demographics:** Ages 18–34, students & early-career professionals (global Android + iOS).
- **Triggers & Pain:** Late-night isolation, boredom, stress, and mindless phone scrolling spiraling into compulsive PMO; intense shame after brittle streak resets (`Day 30 → Day 0`); extreme distrust of cloud-stored confessions after the QUITTR Firebase leak; rage at $12/mo paywalled panic buttons.
- **Core Job-to-be-Done:** *"Give me a private, discreet app where I can interrupt late-night urges in under 2 seconds, hear my own voice/reasons why I quit, and see monthly progress without feeling judged or exposed."*
- **Primary Modules Used:** `M2` (✓/✗ Calendar + Twilight Sketchbook), `M4` (Voice/Text Affirmation Vault), `M5` (SOS Urge Shield), `M7` (Focus Dot Dash / Urge Bubble Pop), `M8` (Encrypted Drive Backup + Discreet Lock).

#### Persona 2: The Overwhelmed Procrastinator / ADHD Avoidance Brain
- **Demographics:** Ages 16–38, creatives, engineers, university students, knowledge workers.
- **Triggers & Pain:** Task paralysis, emotional avoidance, endlessly postponing to-dos, and abandoning rigid productivity trackers the first time a streak breaks. Needs visual dopamine warmth, low friction, and gentle sensory grounding.
- **Core Job-to-be-Done:** *"Help me notice avoidance triggers without self-hatred, anchor my focus with calming audio and a friendly companion, and make showing up feel like painting a canvas."*
- **Primary Modules Used:** `M2` (Multi-habit Focus track + 3s check-in), `M3` (Pip bonding + Pigment Drops + studio unlocks), `M6` (Magical Chimes & Focus Soundscapes), `M7` (Ink Flow Doodle / Breath Canvas Mandala).

#### Persona 3: The Smoking / Vaping / Compulsive Habit Quitter
- **Demographics:** Ages 20–45, individuals quitting cigarettes, vaping, sugar, or late-night snacking.
- **Triggers & Pain:** Acute 3–5 minute physical/oral cravings (after meals, work stress, social breaks); clinical quit-smoking apps feel cold and ignore cross-triggers like anxiety or poor sleep.
- **Core Job-to-be-Done:** *"Keep my hands and eyes busy for 60–90 seconds when a craving hits, show me how many days of the month I won, and help me wind down to sleep."*
- **Primary Modules Used:** `M1` (Savings/days-reclaimed metrics), `M2` (Daily ✓/✗ + trigger tags), `M5` (60s Hold-to-Surf breathing wave), `M6` (Sleep Soundscapes + Fade-Out Timer), `M7` (Urge Bubble Pop).

---

## 2. Domain Data Model & State Architecture (Data Shape Before Logic)

> **Architectural Invariant:** All modules read and mutate through typed repositories backed by `expo-sqlite` (WAL mode + SQLCipher) and synchronous `react-native-mmkv` fast caches. Every syncable entity carries `revision`, `updated_at`, `deleted_at` (tombstone), and `device_id` for deterministic zero-server conflict resolution.

### 2.1 Canonical TypeScript Domain Interfaces

```ts
export type HabitCategory = 'porn' | 'procrastination' | 'smoking' | 'custom';
export type DayStatus = 'tick' | 'cross';
export type ThemeMode = 'daylight' | 'twilight';

export type PipMoodState =
  | 'CALM_PAINTING'
  | 'CHEERING'
  | 'COMFORTING_CURIOUS'
  | 'SHIELDING'
  | 'SLEEPING';

export type UrgeToolType =
  | 'breath_canvas'
  | 'bubble_pop'
  | 'ink_doodle'
  | 'dot_dash'
  | 'sos_affirmation';

export type UrgeOutcome = 'surfed' | 'relapsed' | 'paused';

export type TriggerTag =
  | 'boredom'
  | 'stress'
  | 'late_night'
  | 'loneliness'
  | 'social'
  | 'avoidance'
  | 'custom';

export interface Habit {
  id: string;                 // UUIDv4
  title: string;              // e.g., "Clear Mornings", "Deep Work", "Smoke-Free"
  category: HabitCategory;
  colorHex: string;           // Gouache pigment hex (e.g. '#2E8B6E')
  iconKey: string;            // 'shield' | 'bolt' | 'leaf' | 'brush'
  targetDays: number;         // Default 90
  dailyCostValue: number;     // Optional savings metric (e.g. pack cost or mins saved)
  isArchived: boolean;
  sortOrder: number;
  revision: number;
  updatedAt: number;          // Epoch ms (UTC)
  deletedAt: number | null;   // Tombstone epoch ms
  deviceId: string;
}

export interface DailyLog {
  id: string;                 // Deterministic `${habitId}_${logDate}`
  habitId: string;
  logDate: string;            // Local calendar ISO 'YYYY-MM-DD'
  status: DayStatus;          // 'tick' | 'cross'
  urgeIntensity: number;      // 0..5 (0 = none/unlogged, 5 = peak wave)
  triggerTag: TriggerTag | null;
  note: string | null;        // Max 500 chars
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
  deviceId: string;
}

export interface DoodleStroke {
  colorHex: string;
  strokeWidth: number;
  pointsSvgPath: string;      // Compact SVG path string in 300x200 virtual space
}

export interface Affirmation {
  id: string;                 // UUIDv4
  habitId: string | null;     // null = global across all tracks
  textContent: string;        // Primary self-reminder
  doodleStrokesJson: string | null; // JSON.stringify(DoodleStroke[])
  doodleSnapshotPath: string | null; // Local cached PNG filename in /affirmations/
  audioFileName: string | null;      // Local `.m4a` relative path in /affirmations/
  audioDurationMs: number;
  audioSha256: string | null; // Content hash for deduplicated Drive upload
  triggerTag: TriggerTag | null;
  isPinnedForSos: boolean;
  playCount: number;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
  deviceId: string;
}

export interface CompanionState {
  id: 'primary';
  petName: string;            // Default 'Pip'
  species: 'fox_brush';
  pigmentDrops: number;       // Non-punitive currency earned via ✓ & urge wins
  totalXp: number;            // Cumulative, never decremented
  moodState: PipMoodState;
  equippedBrushId: string;
  equippedAccessoryId: string | null;
  equippedPaperId: string;
  unlockedItemsJson: string;  // JSON.stringify(string[]) e.g. ['brush_sage', 'paper_cotton']
  canvasSeed: number;
  lastActiveAt: number;       // Epoch ms; used only for warm welcome-back text
  revision: number;
  updatedAt: number;
  deviceId: string;
}

export interface UrgeSession {
  id: string;                 // UUIDv4
  habitId: string | null;
  toolUsed: UrgeToolType;
  durationSec: number;
  outcome: UrgeOutcome;
  pigmentDropsAwarded: number;
  triggerTag: TriggerTag | null;
  createdAt: number;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
  deviceId: string;
}

export interface AudioMixLayer {
  stemId: string;             // e.g. 'rain_paper' | 'hearth_fire' | 'magical_chimes' | 'voice_loop'
  volume: number;             // 0.0 .. 1.0
  enabled: boolean;
}

export interface AudioPreset {
  id: string;                 // UUIDv4 or built-in 'preset_deep_sleep'
  title: string;
  mode: 'affirmation' | 'magical' | 'sleep';
  layersJson: string;         // JSON.stringify(AudioMixLayer[])
  defaultTimerMinutes: number; // 0 = continuous, else 15 | 25 | 45 | 60
  fadeOutSeconds: number;     // Default 30
  affirmationIntervalSec: number; // For 'affirmation' mode (e.g. 30s)
  isBuiltIn: boolean;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
  deviceId: string;
}

export interface SyncMeta {
  key: string;                // e.g. 'head_revision' | 'last_sync_epoch' | 'drive_snapshot_file_id'
  value: string;
  updatedAt: number;
}

export interface MonthResilienceSummary {
  yearMonth: string;          // 'YYYY-MM'
  habitId: string | 'ALL';
  tickCount: number;
  crossCount: number;
  loggedDaysCount: number;
  elapsedEligibleDays: number;
  monthlyWinPct: number;      // 0..100 integer
  canvasStage: 0 | 1 | 2 | 3 | 4;
  nextStageTicksNeeded: number;
  topTriggerTag: TriggerTag | null;
}
```

### 2.2 Local SQLite Schema (`rewire.db` — WAL + SQLCipher)

```sql
PRAGMA foreign_keys = ON;

-- 1. Habits / Rewire Tracks
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('porn', 'procrastination', 'smoking', 'custom')),
  color_hex TEXT NOT NULL DEFAULT '#2E8B6E',
  icon_key TEXT NOT NULL DEFAULT 'shield',
  target_days INTEGER NOT NULL DEFAULT 90,
  daily_cost_value REAL NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT NOT NULL
);

-- 2. Daily Calendar Logs (Tick ✓ / Cross ✗ below every date)
CREATE TABLE IF NOT EXISTS daily_logs (
  id TEXT PRIMARY KEY NOT NULL, -- `${habit_id}_${log_date}`
  habit_id TEXT NOT NULL REFERENCES habits(id),
  log_date TEXT NOT NULL,       -- 'YYYY-MM-DD' local calendar date
  status TEXT NOT NULL CHECK (status IN ('tick', 'cross')),
  urge_intensity INTEGER NOT NULL DEFAULT 0 CHECK (urge_intensity BETWEEN 0 AND 5),
  trigger_tag TEXT,
  note TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT NOT NULL,
  UNIQUE(habit_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_logs_habit_date
  ON daily_logs(habit_id, log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_daily_logs_date
  ON daily_logs(log_date) WHERE deleted_at IS NULL;

-- 3. Personal Affirmations Vault (Text + Doodle + Offline Voice Recording)
CREATE TABLE IF NOT EXISTS affirmations (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),
  text_content TEXT NOT NULL,
  doodle_strokes_json TEXT,
  doodle_snapshot_path TEXT,
  audio_file_name TEXT,
  audio_duration_ms INTEGER NOT NULL DEFAULT 0,
  audio_sha256 TEXT,
  trigger_tag TEXT,
  is_pinned_for_sos INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_affirmations_sos
  ON affirmations(is_pinned_for_sos, updated_at DESC) WHERE deleted_at IS NULL;

-- 4. Companion ("Pip") State & Canvas Progression Unlocks
CREATE TABLE IF NOT EXISTS companion_state (
  id TEXT PRIMARY KEY NOT NULL DEFAULT 'primary',
  pet_name TEXT NOT NULL DEFAULT 'Pip',
  species TEXT NOT NULL DEFAULT 'fox_brush',
  pigment_drops INTEGER NOT NULL DEFAULT 0,
  total_xp INTEGER NOT NULL DEFAULT 0,
  mood_state TEXT NOT NULL DEFAULT 'CALM_PAINTING',
  equipped_brush_id TEXT NOT NULL DEFAULT 'brush_sage',
  equipped_accessory_id TEXT,
  equipped_paper_id TEXT NOT NULL DEFAULT 'paper_cotton',
  unlocked_items_json TEXT NOT NULL DEFAULT '["brush_sage","paper_cotton"]',
  canvas_seed INTEGER NOT NULL DEFAULT 42,
  last_active_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  device_id TEXT NOT NULL
);

-- 5. Urge-Surfing Session History (Local Insight Only)
CREATE TABLE IF NOT EXISTS urge_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),
  tool_used TEXT NOT NULL CHECK (
    tool_used IN ('breath_canvas', 'bubble_pop', 'ink_doodle', 'dot_dash', 'sos_affirmation')
  ),
  duration_sec INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('surfed', 'relapsed', 'paused')),
  pigment_drops_awarded INTEGER NOT NULL DEFAULT 0,
  trigger_tag TEXT,
  created_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_urge_sessions_created
  ON urge_sessions(created_at DESC) WHERE deleted_at IS NULL;

-- 6. Sound Studio Mix Presets
CREATE TABLE IF NOT EXISTS audio_presets (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('affirmation', 'magical', 'sleep')),
  layers_json TEXT NOT NULL,
  default_timer_minutes INTEGER NOT NULL DEFAULT 0,
  fade_out_seconds INTEGER NOT NULL DEFAULT 30,
  affirmation_interval_sec INTEGER NOT NULL DEFAULT 30,
  is_built_in INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT NOT NULL
);

-- 7. Zero-Server Sync Watermarks & Encryption Envelope Metadata
CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

### 2.3 `react-native-mmkv` Fast-Cache Keys

MMKV (`rewire.fastcache`, encrypted via SecureStore key) eliminates cold-boot flash before SQLite hydrates:

| MMKV Key | Type | Purpose |
|---|---|---|
| `ui.theme_mode` | `'daylight' \| 'twilight'` | Immediate theme render on cold launch |
| `ui.active_habit_filter` | `string` (`'ALL'` or `habit.id`) | Restores last selected paint jar on Home Canvas |
| `ui.onboarding_completed` | `boolean` | Routes directly to Home Canvas (0.0s) vs Onboarding |
| `ui.discreet_icon_key` | `'default' \| 'sketchbook' \| 'notes'` | Tracks active launcher alias |
| `ui.app_lock_enabled` | `boolean` | Gates UI with Biometric/PIN prompt before canvas mount |
| `cache.month_summary.<YYYY-MM>.<habitId>` | JSON (`MonthResilienceSummary`) | Instant header pill & Canvas Evolution stage on boot |
| `cache.today_stamps.<YYYY-MM-DD>` | JSON (`Record<habitId, DayStatus>`) | Instant today-cell render & Home Widget sync |
| `cache.sos_pinned_ids` | JSON (`string[]`) | Guarantees <1.5s SOS Shield affirmation load without waiting on SQL join |
| `cache.pip_snapshot` | JSON (`{ petName, moodState, pigmentDrops, equippedBrushId, equippedPaperId }`) | Instant companion render |
| `audio.last_preset_id` | `string` | Restores user's preferred Sound Studio mix |
| `sync.device_id` | `string` (UUIDv4 generated once) | Deterministic tie-breaker for LWW sync |
| `sync.drive_enabled` | `boolean` | Controls whether Google Drive sync UI/auto-sync is active |

### 2.4 Explicit Resilience Scoring Rules (Anti-Shame Mathematics)

1. **Monthly Win % (`monthlyWinPct`):**
   - For a single habit in month `YYYY-MM`:
     - Let `ticks` = count of active (`deleted_at IS NULL`) `daily_logs` with `status = 'tick'` in `YYYY-MM`.
     - Let `crosses` = count of active `daily_logs` with `status = 'cross'` in `YYYY-MM`.
     - Let `logged = ticks + crosses`.
     - **Formula:**
       - If `logged === 0`: `monthlyWinPct = 0` (displayed neutrally as `"Ready to paint"` instead of `"0%"`).
       - Otherwise: `monthlyWinPct = Math.round((ticks / logged) * 100)`.
   - For the `'ALL'` filter view in month `YYYY-MM`:
     - Aggregate across all non-archived habits: `monthlyWinPct = logged === 0 ? 0 : Math.round((totalTicks / totalLogged) * 100)`.
   - *Why `ticks / logged` instead of dividing by total calendar days?* Unlogged days (e.g., busy travel or future days in the month) never silently penalize the user's score; every logged day is an honest data point.

2. **Non-Brittle Canvas Evolution Stages (`0..4`):**
   - Computed from **cumulative monthly `tickCount`** (in `'ALL'` view, unique calendar dates with at least one `tick` and zero unacknowledged all-cross days, or per-habit `tickCount` when filtered to one paint jar):
     - **Stage 0 (`0–2` ticks):** *Pencil Under-Drawing* — graphite sketchbook hills, easel frame, potted outline.
     - **Stage 1 (`3–6` ticks):** *First Watercolor Wash* — morning sky & sage meadow washes bleed into canvas margins.
     - **Stage 2 (`7–14` ticks):** *Gouache Botanicals & Details* — painted trees, lanterns, brush jars fill the border.
     - **Stage 3 (`15–23` ticks):** *Vibrant Studio Life* — butterflies, warm sunlit beams, floating gold sparkles.
     - **Stage 4 (`24+` ticks):** *Masterpiece Gold-Leaf Frame* — full hand-inked gold frame + permanent archival entry in Monthly Gallery Wall.
   - **Monotonic Anti-Shame Invariant:** Changing a day to `cross` (`✗`) or missing days **never** drops `canvasStage` below what `tickCount` supports, and **never** erases already-unlocked monthly art strokes unless the user explicitly removes a previously placed `✓` (undo).

3. **Zero-Shame `cross` (`✗`) Trigger-Awareness Model:**
   - Stamping `✗` does **not** reset any counter to `0`, subtract Pigment Drops, or injure Pip.
   - Instead, it offers a single skippable reflection chip row (`Boredom`, `Stress`, `Late Night`, `Loneliness`, `Social`, `Avoidance`) + `urgeIntensity (1..5)`.
   - Completing a `✗` reflection increments `crossCount` and updates `topTriggerTag` so the user sees actionable brain patterns (*"4 of 5 slips happened Late Night — try Twilight Mode + Rain at 10 PM"*) rather than moral shame.

---

## 3. Module-by-Module Functional & Technical Specifications (`M1`–`M8`)

---

### M1: Core Domain, Local SQLite+MMKV Persistence & Resilience Engine

#### Purpose
Provides the encrypted, offline-first data foundation, deterministic ID/timestamp/revision management, MMKV fast-cache synchronization, and pure-function resilience scoring (`Monthly Win %`, `CanvasStage`, trigger insights) consumed by all UI modules (`M2`–`M8`).

#### User Stories
- **US-M1.1:** As a privacy-sensitive user, I want my habit logs, notes, and voice memo metadata encrypted locally at rest without creating an online account so nobody—not even the app developers—can read them.
- **US-M1.2:** As a daily user, I want the app to open directly to my current month and scores in under 500ms offline.
- **US-M1.3:** As a recovering user, I want one slip (`✗`) to preserve my monthly progress percentage and trigger insights rather than resetting everything to zero.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - `initLocalStore(): Promise<void>` — fetches/provisions 256-bit SQLCipher key in `expo-secure-store`, opens `rewire.db`, sets `PRAGMA key` + `PRAGMA journal_mode = 'wal'`, runs idempotent schema migrations, seeds default `companion_state` and built-in `audio_presets`.
  - `upsertHabit(input: CreateHabitInput | UpdateHabitInput): Promise<Habit>`
  - `stampDailyLog(input: { habitId: string; logDate: string; status: DayStatus; urgeIntensity?: number; triggerTag?: TriggerTag | null; note?: string | null }): Promise<{ log: DailyLog; summary: MonthResilienceSummary }>`
  - `clearDailyLog(habitId: string, logDate: string): Promise<MonthResilienceSummary>` (soft-delete sets `deleted_at` + bumps `revision`)
  - `getMonthLogs(yearMonth: string, habitId: string | 'ALL'): Promise<DailyLog[]>`
  - `computeMonthResilience(logs: DailyLog[], yearMonth: string, habitId: string | 'ALL'): MonthResilienceSummary` (pure deterministic function)
- **Outputs:**
  - Persisted encrypted SQLite rows with incremented `revision`, `updated_at = Date.now()`, `device_id`.
  - Synchronously refreshed MMKV keys (`cache.month_summary.*`, `cache.today_stamps.*`).

#### UI / UX Behavior
- Headless core module with zero direct screens; drives Onboarding (`Screen 1`) habit preset creation (`Porn-Free`, `Procrastination / Focus`, `Smoke-Free`, `Custom`) and Settings (`Screen 7`) local data inventory counts (`42 Check-ins, 7 Affirmations, 3 Voice Memos`) + one-tap "Wipe All Local Data".
- Ensures cold launch renders cached MMKV state immediately while SQLite WAL opens asynchronously in the background.

#### Edge Cases
- **Midnight / Timezone Travel:** `logDate` is always keyed to local `'YYYY-MM-DD'` at check-in time; moving timezones never shifts past stamped dates backward or forward.
- **Future Date Guard:** UI prevents stamping dates > local `today`, while repository rejects `logDate > localToday()` unless explicit test mode.
- **SQLCipher Key Missing / Corrupted Migration:** On fresh install, generate cryptographically random 32-byte hex key via `expo-crypto` and store with `SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. Never overwrite an existing non-empty `rewire.db` if SecureStore fails to unlock—surface a recoverable prompt instead of silently wiping data.
- **Tombstone Retention:** Soft-deleted rows (`deleted_at IS NOT NULL`) remain in SQLite for 90 days before local vacuuming so `M8` Drive sync propagates deletions accurately.

#### Acceptance Criteria
- [ ] Cold launch loads cached `MonthResilienceSummary` from MMKV in `< 100ms` JS time without blocking UI thread.
- [ ] `rewire.db` cannot be opened by standard unencrypted `sqlite3` CLI without the SecureStore key (verified via SQLCipher encryption check).
- [ ] `computeMonthResilience` returns exact `Monthly Win %` and `canvasStage (0..4)` across 100% of unit cases (0 logs, mixed `✓`/`✗`, multi-habit `'ALL'` aggregation, month boundaries, leap-year Feb 29).
- [ ] Every repository mutation increments `revision`, updates `updated_at`, stamps `device_id`, and leaves `deleted_at` intact on soft deletes.

---

### M2: Painterly Canvas & Tick (`✓`) / Cross (`✗`) Calendar Module

#### Purpose
Delivers the signature visual centerpiece of *Rewire Canvas*: a warm, cartoonistic sketchbook calendar where **every date numeral sits above a dedicated painterly stamp well** (`✓` or `✗`), framed by a 5-stage progressive border illustration rendered at 60fps via `@shopify/react-native-skia`.

#### User Stories
- **US-M2.1:** As a user, I want to tap under any date on the calendar and stamp a tactile painted Tick (`✓`) or Cross (`✗`) in 3 seconds or less.
- **US-M2.2:** As a user tracking multiple habits, I want top gouache paint jars (`All`, `Porn-Free`, `Focus`, `Smoke-Free`) to filter my canvas instantly.
- **US-M2.3:** As a user tempted late at night, I want a warm **Twilight Sketchbook** dark theme that avoids harsh `#000000` glare while keeping watercolor contrast crisp.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - `habits: Habit[]` (for top Gouache Paint Jars filter bar)
  - `logs: DailyLog[]` for active `yearMonth`
  - `summary: MonthResilienceSummary` (`monthlyWinPct`, `canvasStage`, `tickCount`, `crossCount`)
  - `themeMode: ThemeMode` (`'daylight' | 'twilight'`)
  - `equippedPaperId: string` (from `M3` companion state)
- **Outputs:**
  - Emits `onStampDay(habitId, logDate, status)` → invokes `M1.stampDailyLog()` + `M3.onCheckInReaction(status)`.
  - Emits `onLongPressDay(logDate)` → opens **Date Sketch Card** bottom sheet (`✓`/`✗` per habit, 1–5 urge intensity slider, trigger tag, reflection note).
  - Emits `onRequestMonthlyPosterExport()` → exports offscreen Skia `Image` PNG for privacy-safe Gallery Wall / sharing.

#### UI / UX Behavior
- **Theme Tokens:**
  - *Daylight Studio:* Paper `#F9F4EA`, Card `#FFFDF8`, Parchment `#EFE6D5`, Charcoal `#2B2836`, Graphite `#645F70`, Emerald `#2E8B6E`, Gold `#E8A838`, Terracotta `#D16B54`.
  - *Twilight Sketchbook:* Paper `#1C1B24`, Card `#262432`, Ink `#F2ECE1`, Emerald `#4FB894`, Terracotta `#E08670`, Shield `#5E81AC`.
- **Cell Anatomy (`≥ 44x56dp` tap target):**
  - Top 40%: Tabular numeral (`1..31`, `fontVariant: ['tabular-nums']`); today's date circled in a hand-drawn gold pencil loop.
  - Bottom 60%: Dedicated stamp well directly below the numeral. Renders Skia `Path` trim animation (`start=0`, `end=strokeProgress` over `220–380ms`):
    - **✓:** Emerald (`#2E8B6E` / `#4FB894`) organic brush stroke + `BlurMask` watercolor halo + `NotificationFeedbackType.Success` haptic.
    - **✗:** Terracotta (`#D16B54` / `#E08670`) gentle two-stroke sketch cross + `ImpactFeedbackStyle.Soft` + non-blocking 1-tap trigger tag chip bar (`Boredom`, `Stress`, `Late Night`, `Loneliness`).
- **3-Second Quick-Stamp Popover:** Single tap on an empty/today cell pops a floating 2-brush radial pill (`[ ✓ Painted ]` | `[ ✗ Trigger ]` | `[ 📝 Note ]`) right above the thumb.
- **60fps Performance Architecture:**
  - Procedural SkSL `PAPER_GRAIN_SKSL` shader (`RuntimeEffect`) provides cold-press paper texture with zero bitmap bloat.
  - Progressive 5-stage border illustration (`Stage 0..4`) renders into a cached offscreen Skia `Image` (`Skia.Surface.MakeOffscreen`) invalidated **only** when `canvasStage`, `yearMonth`, or `themeMode` changes.

#### Edge Cases
- **All-Habits View (`'ALL'`) Tap Ambiguity:** When `'ALL'` is active and user has >1 habit, tapping a date cell opens the floating pill with habit dots or defaults quick-stamp to the primary habit while long-press lets the user toggle each habit independently. Cell badge shows split pigment arcs if multiple habits are logged on the same day.
- **Small Screens (e.g., 320–360dp width):** Grid dynamically computes cell width `(screenWidth - horizontalCanvasMargin * 2 - 6 * gap) / 7` while preserving minimum `44dp` touch slop.
- **Accessibility / Screen Readers:** Every cell exposes `accessibilityLabel="December 7, Porn-Free: Tick painted"` and `accessibilityActions` for `Paint Tick`, `Paint Trigger Cross`, and `Open Note`.

#### Acceptance Criteria
- [ ] Every calendar date displays its date numeral strictly above its dedicated stamp well.
- [ ] Single-tap check-in completes in `≤ 2` taps and `< 3 seconds` from Home screen without modal navigation.
- [ ] Skia calendar scrolls/switches months at steady `55–60fps` on mid-tier Android with zero offscreen snapshot memory leaks (`Image` disposed cleanly on regeneration).
- [ ] Stamping `✗` never downgrades `canvasStage` or erases previously painted border layers.
- [ ] Daylight Studio and Twilight Sketchbook both satisfy `≥ 4.5:1` WCAG text contrast on date numerals and header metrics.

---

### M3: "Pip" Cartoon Companion & Bonding Engine

#### Purpose
Provides the emotionally warm, guilt-free "human-engaging element" (*Pip the Studio Brush-Fox*) that transforms habit tracking from lonely willpower into a cozy creative partnership—without *Habitica*-style HP penalties or *Tamagotchi* permadeath.

#### User Stories
- **US-M3.1:** As a user, I want Pip to celebrate my `✓` days with joyful animations and comfort me with zero judgment on `✗` days.
- **US-M3.2:** As a user surviving an intense urge, I want Pip to visually hold up a glowing shield alongside me and award **Pigment Drops** for my courage.
- **US-M3.3:** As a returning user after a busy week away, I want Pip to welcome me warmly (*"I kept your paints fresh while you were away"*) instead of dying or punishing me.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - `companionState: CompanionState`
  - Domain events: `DAY_TICK_STAMPED`, `DAY_CROSS_STAMPED`, `SOS_OPENED`, `SOS_SURFED_WIN`, `AFFIRMATION_CREATED`, `SLEEP_TIMER_ACTIVE`, `USER_TAPPED_PIP`
  - Active habit `colorHex` (dynamically tints Pip's brush-tail pigment)
- **Outputs:**
  - Transitioned `PipMoodState` (`CALM_PAINTING`, `CHEERING`, `COMFORTING_CURIOUS`, `SHIELDING`, `SLEEPING`) driving the `rive-react-native` State Machine inputs (`moodEnum`, `tailColorHex`, `tapTrigger`).
  - Updated `pigmentDrops`, `totalXp`, and `unlockedItemsJson` persisted to `companion_state`.
  - Contextual 1–2 sentence speech bubble (mixing curated warm copy + occasionally quoting a random user affirmation).

#### UI / UX Behavior
- **5-State Emotional Machine:**
  1. `CALM_PAINTING` (Default Home idle): Pip dips its brush tail on a mini palette, blinks gently.
  2. `CHEERING` (On `✓` stamp or Urge Win): Spring hop + golden gouache sparkles; transitions back to `CALM_PAINTING` after 3s.
  3. `COMFORTING_CURIOUS` (On `✗` stamp): Sits calmly holding a warm mug of tea, tilts head curiously (*"Tough wave today? No judgment—let's map what sparked it."*).
  4. `SHIELDING` (Inside `M5` SOS Urge Shield): Raises a glowing translucent watercolor umbrella/dome and breathes in 4-4-6 cadence.
  5. `SLEEPING` (Inside `M6` Sleep Timer / Twilight wind-down): Curled under a patchwork quilt with soft rising chest and floating `Zzz` doodles.
- **Pigment Drops & Studio Unlocks (Zero Pay-to-Heal):**
  - **Earning Rules:** `+10` Drops per daily `✓`; `+25` Drops per surfed SOS urge or completed `M7` micro-game; `+15` Drops for creating an Affirmation card; `+5` Drops for logging a `✗` reflection (rewarding honesty!).
  - **Unlockable Studio Items (Free Progression):** Cozy berets, vintage round glasses, brush styles (`brush_sage`, `brush_gold_leaf`, `brush_starlight`), seasonal paper textures (`paper_cotton`, `paper_monsoon`, `paper_sakura`, `paper_midnight`).

#### Edge Cases
- **Absence Recovery:** If `Date.now() - lastActiveAt > 72h`, Pip triggers a one-time warm greeting banner (`"I kept your paints fresh while you were away"`) and resets `lastActiveAt`—zero XP/drop subtraction.
- **Rive Asset Fallback:** If `.riv` fails to load or on low-memory environments, render a graceful Skia vector sprite fallback of Pip so the canvas never shows a blank box or crashes.
- **Reduced Motion OS Setting:** When `AccessibilityInfo.isReduceMotionEnabled()` is true, disable hop/bounce loops and show static expressive poses.

#### Acceptance Criteria
- [ ] All 5 `PipMoodState` transitions fire deterministically from domain events and reflect in Rive state-machine inputs within `< 100ms`.
- [ ] Pigment Drops never decrease on `✗` stamps or missed days.
- [ ] Unlocking and equipping a new brush/paper/accessory immediately persists to `companion_state` + MMKV and updates Home Canvas visuals.
- [ ] Returning after simulated 14-day gap displays warm welcome-back message with 0 penalty.

---

### M4: Personal Affirmations Vault

#### Purpose
Operationalizes *"Aap khud ko kya affirmation de rahe hain — jisse jab feeling aaye of bad habits toh aap unko dekhein."* Users author, draw, and record deeply personal reminders while calm so their own voice and words surface instantly during moments of temptation.

#### User Stories
- **US-M4.1:** As a user, I want to write blunt, honest personal affirmations tagged to triggers like `#LateNight` or `#Avoidance` and pin my strongest ones to the SOS Urge Shield.
- **US-M4.2:** As a visual thinker, I want to finger-draw a small cartoon doodle card (`"Keep Going!"`) right inside the app.
- **US-M4.3:** As a user struggling with late-night rationalizations, I want to record a 10–30 second offline voice memo in my own calm voice to play back when an urge hits.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - `createAffirmation({ habitId, textContent, doodleStrokes, audioTempUri, audioDurationMs, triggerTag, isPinnedForSos }): Promise<Affirmation>`
  - `togglePinForSos(id: string): Promise<void>`
  - `deleteAffirmation(id: string): Promise<void>` (soft delete + schedules local `.m4a`/`.png` cleanup after tombstone window or immediate local audio purge on user nuke)
  - Filter query: `ALL | PINNED_SOS | VOICE | DOODLE | habitId`
- **Outputs:**
  - Encrypted `affirmations` SQLite row + immutable `.m4a` voice file in `FileSystem.documentDirectory + 'affirmations/'` + SHA-256 hash (`audioSha256`) + optional `.png` doodle snapshot.
  - Updated MMKV `cache.sos_pinned_ids` array for instant `M5` SOS Shield hydration.

#### UI / UX Behavior
- **3 Card Formats (Deckle-Edge Card Gallery):**
  1. **Ink Note Card:** Editorial *Lora* typography on `canvas.card` (`#FFFDF8`) with habit pigment dot + trigger pill.
  2. **Finger-Doodle Card:** Built-in mini Skia canvas (3 brush widths, 6 gouache swatches, undo stroke, clear) saving both vector `DoodleStroke[]` JSON and cached PNG thumbnail.
  3. **Self-Voice Memo Card:** Waveform bar + 1-tap play/pause via `expo-audio` (`useAudioRecorder(RecordingPresets.HIGH_QUALITY)` capped at 60s max per card to keep Drive sync lean).
- **SOS Pinning:** Clear pin toggle (`📌 Pinned to SOS`) with max 5 pinned cards surfaced at the front of `M5` carousel (other cards remain browsable via `Next Card`).

#### Edge Cases
- **Microphone Permission Denied:** Gracefully explain why mic permission is needed for self-voice memos and keep Text + Doodle creation 100% functional.
- **App Backgrounded During Recording:** Automatically stop and save partial recording (`>= 1s`) cleanly via `expo-audio` lifecycle listener so no corrupt `.m4a` file is left behind.
- **Zero Pinned Cards on Day 1:** Onboarding (`Screen 1`) seeds at least 1 starter/user-written affirmation pinned to SOS; if the user deletes all cards, `M5` gracefully falls back to a warm prompt + quick-add CTA.

#### Acceptance Criteria
- [ ] User can create, edit, filter, pin/unpin, and delete Text, Doodle, and Voice affirmations completely offline.
- [ ] Recorded `.m4a` files save inside app sandbox `documentDirectory/affirmations/`, compute `audioSha256`, and play back cleanly offline.
- [ ] Pinning/unpinning updates `cache.sos_pinned_ids` immediately so `M5` reflects changes on next open.

---

### M5: SOS Urge Shield ("60-Second Plasticity Window")

#### Purpose
Provides an immediate (<1.5s render), zero-shame, globally accessible crisis intervention modal triggered when acute urges (PMO, doomscrolling, smoking, task-avoidance panic) strike—operationalizing the **60-Second Plasticity Window** requested by Reddit users.

#### User Stories
- **US-M5.1:** As a user experiencing an acute craving, I want to tap a persistent SOS button from anywhere in the app (or Home widget) and immediately see my pinned personal affirmation and voice memo—no menus, no login, no paywall.
- **US-M5.2:** As a user riding out a wave, I want a hold-to-surf 60-second breathing halo with calming heartbeat haptics that shifts my nervous system out of autopilot.
- **US-M5.3:** As a user whose urge is still loud after reading my note, I want 1-tap redirection straight into a 60s micro-game (`M7`) or calming soundscape (`M6`), and a celebratory *"The urge passed — Paint a Win"* completion button.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - Global trigger (`openSosShield(habitId?: string)`)
  - MMKV `cache.sos_pinned_ids` + `affirmations` repository (pinned cards first)
- **Outputs:**
  - Sets `M3` Pip state to `SHIELDING`.
  - On completion or exit, persists an `UrgeSession` row (`toolUsed: 'sos_affirmation'`, `durationSec`, `outcome: 'surfed' | 'paused' | 'relapsed'`, `pigmentDropsAwarded`, `triggerTag`) and optionally marks today's `DailyLog` if user chooses to paint a `✓` or log a `✗`.

#### UI / UX Behavior
- **Global Persistent Entry:** Raised centered **SOS Shield Pill** in the bottom dock (plus deep-link `rewirecanvas://sos` for OS Home/Lock widgets).
- **Automatic Low-Glare Mode:** Opens in calming Twilight Indigo (`#1C1B24` / `#3D5275` watercolor wash) to soothe late-night nervous-system arousal.
- **Layout Stack (Top-to-Bottom, Zero Scroll Needed for Core Actions):**
  1. **Pip Shielding Banner:** Pip under translucent watercolor umbrella (*"Umbrella's up. Stay with me for 60 seconds."*).
  2. **Personal Affirmation Carousel:** User's pinned Text / Doodle / `[ ▶ Play My Voice Memo ]` card front-and-center, with `[ ↻ Next Card ]`.
  3. **60-Second Hold-to-Surf Breathing Halo:** Oversized Skia radial watercolor tide + `4s Inhale → 4s Hold → 6s Exhale` visual ring. Holding triggers `expo-haptics` slowing rhythmic pulses (`60 BPM → 48 BPM`) and increments a 60s circular progress arc.
  4. **1-Tap Redirection Bar:** `[ 🎨 60s Micro-Game ]` (launches `M7` chooser or instant game) and `[ 🌧️ Calm Sound ]` (starts `M6` Urge Calm preset).
  5. **Resolution Footer:** `[ ✓ The urge passed — Paint a Win ]` (awards `+25 Pigment Drops`, logs `'surfed'` `UrgeSession`, triggers Pip `CHEERING`) or discreet `[ Log Trigger & Rest ]`.

#### Edge Cases
- **Hardware Back / Accidental Swipe Dismiss:** If `elapsedSec >= 10` and user dismisses before clicking Win, save `outcome: 'paused'` silently without nagging confirmation dialogs.
- **Audio Focus Conflict:** Playing a voice memo inside SOS automatically ducks or pauses any background `M6` ambient loop cleanly, then restores or stops without overlap.
- **No Voice Memo Attached:** Hide the audio play button cleanly on text-only cards rather than showing a disabled placeholder.

#### Acceptance Criteria
- [ ] Tapping SOS Shield renders the modal with pinned personal affirmation visible in `< 1.5s` cold-from-home and `< 300ms` warm.
- [ ] Zero paywall, zero login gate, and zero guilt-inducing copy anywhere inside `M5`.
- [ ] Holding the Breathing Halo runs smooth 60fps Skia expansion + haptic phase cues (`4s / 4s / 6s`) and completes the 60s plasticity timer cleanly.
- [ ] Clicking *"The urge passed — Paint a Win"* writes an `UrgeSession` (`outcome = 'surfed'`), awards `+25` Pigment Drops, and updates Pip state.

---

### M6: Sound Studio (Affirmations, Magical Chimes, Sleep Soundscapes)

#### Purpose
Provides an offline-capable, multi-layer audio sanctuary using `expo-audio` for subconscious affirmation priming, focus chimes (anti-procrastination), and sleep wind-down (eliminating late-night scrolling/PMO windows).

#### User Stories
- **US-M6.1:** As a user winding down at night, I want to mix gentle rain, hearth crackles, and warm drones with a 30–60 minute fade-out sleep timer so I fall asleep without grabbing my phone.
- **US-M6.2:** As an affirmation user, I want my own recorded voice memos to loop gently at adjustable intervals over soft ambient pads.
- **US-M6.3:** As a procrastinator, I want a 25-minute Magical Chimes focus block with Pip co-working beside me.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - Bundled 20–40s seamless crossfaded `.m4a` stems (`rain_paper`, `hearth_fire`, `night_crickets`, `magical_chimes`, `tibetan_drone`, `brown_noise`) + user voice memos from `M4`.
  - `AudioPreset` records from SQLite (`audio_presets`).
  - Sleep Timer duration (`0 | 15 | 25 | 30 | 45 | 60` mins).
- **Outputs:**
  - Concurrent `expo-audio` `AudioPlayer` instances (`loop = true`, background playback enabled via `setAudioModeAsync`).
  - Saved custom user mixes in `audio_presets`.
  - Emits `SLEEP_TIMER_ACTIVE` to `M3` (Pip enters `SLEEPING` under quilt) and optionally dims screen into `twilight` theme.

#### UI / UX Behavior
- **3 Mode Tabs:** `[ Affirmations ]` · `[ Magical ]` · `[ Sleep ]`.
- **Tactile Gouache Mixer:** Up to 3 concurrent stem sliders (`0%–100%`) + optional `[ 🎙️ My Voice Loop ]` toggle (plays pinned voice affirmations every `30s` / `60s` over the pad).
- **Quick Presets:** `[ ✨ Focus Chime 25m ]`, `[ 🌙 Deep Sleep 45m ]`, `[ 🧘 Urge Calm 5m ]`, plus `[ + Save Mix ]`.
- **Smooth Sleep Fade-Out:** During the final `fadeOutSeconds` (default 30s) of an active timer, player volumes step down linearly every second to `0.0` before calling `pause()`, preventing jarring silence wakeups.

#### Edge Cases
- **OS Audio Interruptions (Phone Calls / Alarms):** Configure `expo-audio` interruption mode to duck/pause on incoming calls and resume cleanly only when appropriate.
- **iOS/Android Background Playback:** `app.config.ts` declares `UIBackgroundModes: ["audio"]` (iOS) and `enableBackgroundPlayback: true` (`expo-audio` plugin) so screen-off sleep timers do not terminate prematurely.
- **APK Size Guardrail:** All bundled stems use 64–96 kbps `.m4a` seamless 20–40s loops (`~2–3 MB` total binary footprint).

#### Acceptance Criteria
- [ ] All 3 audio modes (`affirmation`, `magical`, `sleep`) play 100% offline with zero perceptible loop seam.
- [ ] Multi-layer mixer adjusts individual stem volumes smoothly in real time without restarting tracks.
- [ ] Sleep timer steps down volume across the final 30 seconds and pauses playback cleanly at `00:00` even with the screen locked.
- [ ] Custom mixes persist in `audio_presets` and survive app restart + Drive restore.

---

### M7: Urge-Surfing Micro-Games Suite

#### Purpose
Breaks acute craving imagery by occupying visuospatial working memory and fine motor attention (the cognitive "Tetris effect") using four <2-second offline Skia + Reanimated mini-games—strictly bounded to 60–90 seconds so the app never becomes a dopamine-trap game itself.

#### User Stories
- **US-M7.1:** As a user mid-craving, I want a tactile mini-game to open in under 2 seconds offline with zero loading screens.
- **US-M7.2:** As a user feeling restless or panicked, I want to choose between calming breathing art (*Breath Canvas Mandala*), satisfying release (*Urge Bubble Pop*), expressive release (*Ink Flow Doodle*), or high-speed focus (*Focus Dot Dash*).
- **US-M7.3:** As a user finishing a 60-second round, I want an automatic gentle stop and a Pigment Drop reward rather than endless addictive levels.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - `launchMicroGame(gameId: 'breath_canvas' | 'bubble_pop' | 'ink_doodle' | 'dot_dash', habitId?: string)`
- **Outputs:**
  - Writes `UrgeSession` (`toolUsed`, `durationSec`, `outcome`, `pigmentDropsAwarded: 25` on full 60s completion, `10` if exited >= 20s).
  - Optional PNG snapshot saved locally for *Ink Flow Doodle* ("Keep Art").

#### UI / UX Behavior
All 4 games run on a shared **Skia `Canvas` + Reanimated v4 `useFrameCallback` / `GestureDetector` + `expo-haptics`** harness:

1. **Breath Canvas Mandala (`breath_canvas`):**
   - Expanding watercolor mandala synced to **4-7-8** breathing (`4s` inhale petal bloom + soft haptic ramp → `7s` hold gold SkSL shimmer → `8s` exhale painting permanent rings). 3 cycles (~57s) completes the mandala.
2. **Urge Bubble Pop (`bubble_pop`):**
   - 15–25 translucent gouache ink bubbles drift upward inside a single `useSharedValue<Bubble[]>` physics loop. Tapping/swiping pops bubbles with ink-splatter particles, pitched harmonic chime (`expo-audio` preloaded stinger), and crisp `ImpactFeedbackStyle.Light`.
3. **Ink Flow Doodle (`ink_doodle`):**
   - 60-second zero-judgment finger-painting pad (`Gesture.Pan()` → smoothed `path.quadTo` + `BlurMask` watercolor bleed). Strokes gently fade into the paper over 15 seconds (symbolizing urges passing), with an optional `[ Save Art ]` PNG export before exit.
4. **Focus Dot Dash (`dot_dash`):**
   - Designed for acute high-urgency cravings: glowing painted targets appear on the canvas for shrinking intervals (`1.8s → 0.7s`) over 45–60 seconds; tapping targets draws a glowing constellation trail across the canvas with ascending chime pitches.

- **Anti-Addiction Guardrail:** Every game ends cleanly at 60–90 seconds with a warm *"Wave surfed! How does the urge feel now?"* check-in (`[ Calm Now ]` / `[ Play Another 60s ]` / `[ Back to Affirmations ]`).

#### Edge Cases
- **Rapid Multi-Touch / High-Frequency Taps:** Hit-testing and path point appends execute strictly on UI-thread Reanimated worklets (`runOnUI` / `Gesture.Pan`) with bounded point buffers (max 2,000 vertices active in `ink_doodle` via fade pruning) to prevent memory growth.
- **Mute / Silent Mode Respect:** Game chimes respect device silent/app mute toggles; haptics remain active unless disabled in Accessibility/Settings.

#### Acceptance Criteria
- [ ] All 4 games (`breath_canvas`, `bubble_pop`, `ink_doodle`, `dot_dash`) launch from tap-to-interactive canvas in `< 2.0s` (target `< 400ms`) offline.
- [ ] Steady `55–60fps` frame pacing during 25-bubble physics and continuous `Gesture.Pan()` ink strokes.
- [ ] Every game enforces the 60–90s completion reflection prompt and logs an accurate `UrgeSession` + Pigment Drops award.

---

### M8: Zero-Server Google Drive `appDataFolder` Encrypted Backup & Restore

#### Purpose
Delivers unhackable, verifiable user-owned cloud backup and multi-device restore without any developer server—directly answering post-QUITTR privacy fears and qualifying for Apple **"Data Not Collected"** and transparent Google Play Data Safety disclosures.

#### User Stories
- **US-M8.1:** As a privacy-first user, I want the app to work 100% offline indefinitely without connecting Google, and optionally back up my data to my own hidden Google Drive `appDataFolder`.
- **US-M8.2:** As a user switching phones, I want to restore all habits, ✓/✗ calendar history, affirmations, voice memos, and Pip unlocks cleanly—even recovering with a personal passphrase if I chose Zero-Knowledge Passphrase mode.
- **US-M8.3:** As a user wanting a fresh start, I want a 1-tap **"Wipe Local & Drive Data + Revoke Access"** switch that permanently deletes everything.

#### Exact Data Inputs / Outputs
- **Inputs:**
  - Google OAuth token scoped strictly to `https://www.googleapis.com/auth/drive.appdata` via `@react-native-google-signin/google-signin`.
  - Encryption key mode:
    - *Mode A (Seamless Device-Keyed):* 256-bit key in `expo-secure-store`.
    - *Mode B (Zero-Knowledge Passphrase — Recommended):* User recovery phrase → `PBKDF2-SHA256` (100,000+ iterations via `react-native-quick-crypto`) + 16-byte random salt.
- **Outputs:**
  - Remote files inside user's hidden `appDataFolder` via standard `fetch` (`www.googleapis.com/drive/v3/files` & `upload/drive/v3/files`):
    - `rewire_manifest.json` (`{ schemaVersion, lastSyncEpoch, headRevision, deviceId, encryptionMode, encryptionSalt, snapshotSha256, audioMemoIndex }`)
    - `rewire_snapshot_v1.enc` (AES-256-GCM encrypted canonical JSON of `habits`, `daily_logs`, `affirmations`, `companion_state`, `urge_sessions`, `audio_presets`, including 90-day tombstones)
    - `memo_<affirmationId>.m4a.enc` (AES-256-GCM encrypted audio blobs uploaded **once** if `audioSha256` is absent from remote manifest).
  - Updated `sync_meta` (`last_sync_epoch`, `head_revision`, `drive_manifest_file_id`, `drive_snapshot_file_id`).

#### UI / UX Behavior (`Screen 7: Privacy & Backup Vault`)
- **Live Zero-Server Proof Card:** Shows `Developer Server Data: 0 Bytes`, `Account / Tracking ID: None`, and live counts of local SQLite records + voice memos.
- **Drive Backup Controls:** `[ Connect Google Drive (App Data Only) ]`, plain-English explanation that the app **cannot see** personal Drive photos/docs, `[ Backup Now ]`, `[ Restore / Merge ]`, and `[ Choose Recovery Passphrase ]`.
- **Discretion & Nuke Controls:** `[ Biometric / PIN Lock ]`, `[ Discreet App Icon: Sketchbook ]`, `[ Export JSON / PDF Art Journal ]`, `[ Plain-English Privacy Policy ]`, `[ Wipe All Local & Drive Data ]`.

#### Edge Cases
- **Two-Device Offline Conflict Merge:** Inside a single SQLite transaction (`BEGIN IMMEDIATE ... COMMIT`), merge incoming rows record-by-record:
  1. Higher `revision` wins.
  2. If `revision` ties, higher `updated_at` (Last-Write-Wins) wins.
  3. If `updated_at` ties to the millisecond, higher lexicographical `device_id` breaks the tie deterministically.
  4. Tombstones (`deleted_at IS NOT NULL`) win over older revisions so deleted items stay deleted across devices.
  5. For `companion_state.pigment_drops` / `total_xp` / `unlocked_items_json`, union unlocked items and take `Math.max(local, incoming)` for cumulative drops/XP when revisions collide concurrently so user rewards are never lost.
- **Wrong Passphrase on Restore:** AES-256-GCM auth-tag verification fails cleanly *before* mutating SQLite—displaying `"Incorrect recovery passphrase — local data untouched"`.
- **Network Drop Mid-Upload:** `rewire_manifest.json` is patched **only after** `rewire_snapshot_v1.enc` and any new `memo_*.m4a.enc` uploads return HTTP 200, preventing dangling manifest pointers.
- **Zero Telemetry Audit Gate:** No Firebase Analytics, Mixpanel, Sentry breadcrumbs, or ad SDKs anywhere in dependency tree.

#### Acceptance Criteria
- [ ] OAuth requests exclusively `drive.appdata` scope; app operates normally with zero network if user skips Drive backup.
- [ ] Inspecting uploaded `rewire_snapshot_v1.enc` and `memo_*.m4a.enc` blobs confirms valid AES-256-GCM framing (12-byte IV + ciphertext + 16-byte tag) and zero plaintext habit strings.
- [ ] Two-device concurrent edits merge deterministically via `(revision, updated_at, device_id)` + tombstone precedence inside an atomic SQLite transaction.
- [ ] Invalid passphrase aborts restore cleanly with zero local DB corruption.
- [ ] Outbound network traffic audit confirms zero calls outside `oauth2.googleapis.com` and `*.googleapis.com/drive/v3/*` (and optional OS store billing if enabled).

---

## 4. Frontend & Zero-Server Sync Architecture

### 4.1 Concrete React Native / Expo Project Structure

```text
app/
├── app.config.ts                     # Expo CNG config (SQLCipher plugin, expo-audio background, Google Sign-In, discreet icon aliases)
├── package.json
├── assets/
│   ├── fonts/                        # FrauncesSoft, PlusJakartaSans, Lora
│   ├── rive/
│   │   └── pip_brush_fox.riv         # 5-state Rive character state machine
│   └── audio/                        # 64-96kbps 20-40s seamless .m4a stems (~2.5MB total)
│       ├── rain_paper.m4a
│       ├── hearth_fire.m4a
│       ├── night_crickets.m4a
│       ├── magical_chimes.m4a
│       ├── tibetan_drone.m4a
│       └── brush_stinger.m4a
└── src/
    ├── app/                          # Expo Router / Navigation root + Global SOS Overlay portal
    │   ├── _layout.tsx               # App Lock gate, ThemeProvider, DB bootstrap, SOS Portal
    │   ├── onboarding.tsx            # Screen 1: Zero-Account Private Studio setup
    │   └── (tabs)/
    │       ├── index.tsx             # Screen 2: Home Canvas Calendar + Pip
    │       ├── vault.tsx             # Screen 4: Personal Affirmations Vault
    │       ├── studio.tsx            # Screen 5 & 6: Sound Studio + Micro-Games Gallery
    │       └── privacy.tsx           # Screen 7: Privacy & Google Drive Backup Vault
    ├── theme/
    │   ├── tokens.ts                 # Daylight Studio & Twilight Sketchbook palettes + spacing
    │   ├── typography.ts             # Fraunces, Plus Jakarta Sans (tabular-nums), Lora scales
    │   └── ThemeContext.tsx          # MMKV-backed theme switcher + auto-Twilight SOS/Sleep helper
    ├── db/
    │   ├── client.ts                 # SQLCipher + WAL initialization via expo-secure-store key
    │   ├── migrations.ts             # Idempotent DDL for all 7 tables
    │   ├── mmkv.ts                   # Fast-cache typed wrapper & cache invalidation helpers
    │   └── repositories/
    │       ├── habitRepo.ts
    │       ├── dailyLogRepo.ts
    │       ├── affirmationRepo.ts
    │       ├── companionRepo.ts
    │       ├── urgeSessionRepo.ts
    │       ├── audioPresetRepo.ts
    │       └── syncMetaRepo.ts
    ├── domain/
    │   ├── types.ts                  # Canonical TypeScript interfaces
    │   ├── resilience.ts             # Pure Monthly Win %, CanvasStage (0..4), trigger analytics
    │   └── rewards.ts                # Pigment Drop award rules & studio unlock catalog
    ├── modules/
    │   ├── m2-canvas/
    │   │   ├── PainterlyCalendarGrid.tsx
    │   │   ├── PainterlyCalendarCell.tsx    # Skia Path trim ✓/✗ + SkSL paper shader
    │   │   ├── QuickStampPopover.tsx        # 3-second thumb radial pill
    │   │   ├── DateSketchSheet.tsx          # Long-press reflection bottom sheet
    │   │   ├── ProgressiveBorderCanvas.tsx  # Offscreen cached Stage 0..4 artwork
    │   │   └── shaders/paperGrain.ts
    │   ├── m3-companion/
    │   │   ├── PipCompanion.tsx             # rive-react-native + Skia fallback & speech bubble
    │   │   ├── pipStateMachine.ts           # Event-to-PipMoodState reducer
    │   │   └── StudioWardrobeSheet.tsx      # Pigment Drops shop / unlocked items
    │   ├── m4-affirmations/
    │   │   ├── AffirmationGallery.tsx
    │   │   ├── DoodlePadModal.tsx           # Mini Skia 3-brush gouache doodle creator
    │   │   └── VoiceMemoRecorder.tsx        # expo-audio useAudioRecorder (.m4a)
    │   ├── m5-sos-shield/
    │   │   ├── SosUrgeModal.tsx             # Screen 3 global <1.5s crisis overlay
    │   │   ├── BreathingHaloPad.tsx         # 60s hold-to-surf Skia halo + rhythmic haptics
    │   │   └── SosAffirmationCarousel.tsx
    │   ├── m6-sound-studio/
    │   │   ├── SoundStudioScreen.tsx        # Affirmation / Magical / Sleep tabs
    │   │   ├── AmbientMixerPanel.tsx        # Multi-player expo-audio volume sliders
    │   │   └── SleepTimerDial.tsx           # Countdown + 30s linear fade-out controller
    │   ├── m7-micro-games/
    │   │   ├── MicroGameRunner.tsx          # Shared <2s Skia+Reanimated+60s guardrail shell
    │   │   ├── BreathCanvasMandala.tsx
    │   │   ├── UrgeBubblePop.tsx
    │   │   ├── InkFlowDoodle.tsx
    │   │   └── FocusDotDash.tsx
    │   └── m8-drive-sync/
    │       ├── PrivacyVaultScreen.tsx       # Screen 7 UI + 0-Byte proof card + Policy viewer
    │       ├── cryptoEnvelope.ts            # AES-256-GCM + PBKDF2-SHA256 helper
    │       ├── driveRestClient.ts           # GoogleSignin + fetch /drive/v3/files (appDataFolder)
    │       └── conflictMerge.ts             # Atomic SQLite LWW + tombstone merger
    └── services/
        ├── appLockService.ts         # Biometric / PIN gate
        ├── exportService.ts          # Local JSON & high-res Monthly Canvas PNG/PDF export
        └── hapticsService.ts         # Standardized tactile physics wrappers
```

### 4.2 Core Sequence Diagrams

#### (a) 3-Second Daily Tick / Cross Check-In (`M1` + `M2` + `M3`)

```mermaid
sequenceDiagram
    actor User
    participant Grid as "M2 PainterlyCalendarGrid"
    participant Pop as "QuickStampPopover"
    participant Repo as "M1 DailyLogRepo + MMKV"
    participant Skia as "Skia Border Snapshot"
    participant Pip as "M3 Pip Companion"

    User->>Grid: "Tap date well below today's numeral (0.0s)"
    Grid->>Pop: "Open floating [Tick] / [Cross] brush pill"
    User->>Pop: "Tap Tick or Cross (1.5s)"
    Pop->>Grid: "Trigger 220ms Skia Path trim + Haptic impact"
    Pop->>Repo: "stampDailyLog(habitId, logDate, status)"
    Repo->>Repo: "BEGIN TX -> UPSERT daily_logs (rev+1) -> COMMIT"
    Repo->>Repo: "Recompute Monthly Win % & CanvasStage -> Update MMKV"
    Repo-->>Skia: "Stage increased? Regenerate offscreen border Image"
    Repo-->>Pip: "Emit DAY_TICK_STAMPED or DAY_CROSS_STAMPED"
    Pip->>Pip: "Transition to CHEERING (+10 Drops) or COMFORTING_CURIOUS (+5 Drops)"
    Note over User,Pip: "Total perceived check-in loop <= 3.0s; Cross never resets stage or drops"
```

#### (b) 60-Second SOS Urge Flow (`M4` + `M5` + `M6` + `M7`)

```mermaid
sequenceDiagram
    actor User
    participant Dock as "Global SOS Pill / Widget"
    participant SOS as "M5 SosUrgeModal"
    participant Vault as "M4 Affirmations + MMKV"
    participant Halo as "BreathingHaloPad (Skia + Haptics)"
    participant Tool as "M6 Audio / M7 Micro-Game"
    participant DB as "M1 UrgeSessionRepo + M3 Pip"

    User->>Dock: "Tap SOS Urge Shield"
    Dock->>SOS: "Mount Twilight Indigo overlay (<1.5s)"
    SOS->>Vault: "Read cache.sos_pinned_ids + load pinned text/doodle/voice"
    SOS->>DB: "Set PipMoodState = SHIELDING"
    User->>SOS: "Read personal note / Play own .m4a voice memo"
    alt "Hold Breathing Wave"
        User->>Halo: "Press & hold 60s Plasticity Halo"
        Halo->>Halo: "4s-4s-6s Skia tide + 60->48 BPM haptics"
    else "Switch to Redirection Tool"
        User->>Tool: "Tap [60s Micro-Game] or [Calm Sound]"
        Tool->>Tool: "Launch offline Skia game (<2s) or expo-audio mix"
    end
    User->>SOS: "Tap [The urge passed - Paint a Win]"
    SOS->>DB: "Insert UrgeSession (surfed) + Award +25 Pigment Drops + Pip CHEERING"
```

#### (c) Zero-Server Google Drive Incremental Sync & Conflict Merge (`M8`)

```mermaid
sequenceDiagram
    actor User
    participant UI as "M8 PrivacyVaultScreen"
    participant Auth as "GoogleSignin (drive.appdata)"
    participant Crypto as "cryptoEnvelope (AES-256-GCM)"
    participant Drive as "Google Drive REST v3"
    participant DB as "M1 SQLite (BEGIN IMMEDIATE)"

    User->>UI: "Tap Backup Now / Restore"
    UI->>Auth: "getTokens() for drive.appdata scope only"
    UI->>Drive: "GET /drive/v3/files?spaces=appDataFolder"
    alt "Remote manifest + snapshot exist"
        Drive-->>UI: "Download rewire_manifest.json & rewire_snapshot_v1.enc"
        UI->>Crypto: "Derive key (SecureStore or PBKDF2 passphrase) + Decrypt GCM"
        Crypto-->>UI: "Verified JSON payload (or abort on auth-tag failure)"
        UI->>DB: "Atomic LWW merge (revision -> updated_at -> device_id + tombstones)"
    end
    UI->>DB: "Read merged rows + pending audioSha256 memos"
    loop "For each new local .m4a not in remote audioMemoIndex"
        UI->>Crypto: "Encrypt memo_<id>.m4a -> memo_<id>.m4a.enc"
        UI->>Drive: "POST multipart upload to appDataFolder"
    end
    UI->>Crypto: "Encrypt merged snapshot JSON -> rewire_snapshot_v1.enc"
    UI->>Drive: "PATCH rewire_snapshot_v1.enc, then PATCH rewire_manifest.json"
    UI->>DB: "Update sync_meta (last_sync_epoch, head_revision)"
```

---

## 5. Release Roadmap & Verification Plan

### 5.1 Phased Release Roadmap (Path to 1,000,000+ Downloads)

| Release Phase | Modules & Features Included | Growth / 1M-Download Objective |
|---|---|---|
| **V1.0 MVP ("Private Painterly Studio")** | • `M1` Encrypted SQLite + MMKV + Resilience Engine<br>• `M2` Painterly ✓/✗ Calendar + 5-Stage Border Art + Daylight/Twilight themes<br>• `M3` Pip Companion (5 states, Pigment Drops, starter wardrobe)<br>• `M4` Personal Affirmations Vault (Text + Doodle + `.m4a` Voice)<br>• `M5` 1-Tap SOS Urge Shield (60s Plasticity Window)<br>• `M6` Sound Studio (3 modes + 6–8 stems + sleep fade timer)<br>• `M7` 4 Offline Skia Micro-Games<br>• `M8` Optional Zero-Server Google Drive `appDataFolder` Encrypted Sync + Discreet Lock | Win immediate organic trust on `r/NoFap`, `r/pornfree`, `r/procrastination`, `r/androidapps`, and `r/stopsmoking` by shipping a **100% free core** (including SOS & multi-habit tracking) with zero developer servers. |
| **V1.1 Viral Hooks ("Canvas Sharing & Daily Visibility")** | • Privacy-Safe **Monthly Canvas Art Card** export (shares finished watercolor poster + Pip pose with hidden/custom habit title for TikTok/Reels/Reddit)<br>• iOS & Android **Home/Lock Screen Widgets** (1-tap Tick + SOS deep link)<br>• **Focus Sprint Co-Working Mode** (15/25/45m Pip easel timer)<br>• Optional ethical **Canvas Studio Supporter Pack** ($2.99/mo or one-time Studio Pass for extra brush themes & cozy outfits—core recovery stays free forever) | Solve the privacy-vs-virality paradox: users post gorgeous monthly paintings on TikTok/IG without exposing sensitive addiction labels, fueling creator UGC. |
| **V2.0 Expansion ("Proactive Shield & Gentle Sparks")** | • OS-level **Intentional-Friction App Pause** (optional 30–60s breathing + personal affirmation gate before opening triggering apps)<br>• **Anonymous Local-First "Canvas Gallery" & Good-Vibe Sparks** (ephemeral encouragement pings without server-stored habit logs)<br>• Additional seasonal studio worlds & community-translated packs | Deepen retention past Day 90 and expand into global non-English markets. |

### 5.2 Module-by-Module Verification & Test Plan

| Module | Automated Unit / Integration Tests | Device, Performance & Privacy Gates |
|---|---|---|
| **M1 (Core & Persistence)** | Jest unit tests for `computeMonthResilience` (`0..4` stage thresholds, `✓/✗` win %, `'ALL'` aggregation, mid-month/leap-year edges); SQLite DAO integration tests for CRUD, tombstones, and MMKV cache sync. | Verify `rewire.db` rejects unencrypted `sqlite3` reads; measure cold MMKV read `< 100ms`. |
| **M2 (Painterly Calendar)** | Component snapshot & interaction tests for `PainterlyCalendarCell` (tap popover, long-press sheet, Daylight/Twilight tokens, accessibility labels). | Profile Android mid-tier device with Reanimated/Skia FPS overlay: month scroll & stamp animation maintain `55–60fps`; inspect offscreen `SkImage` disposal across 12 month flips. |
| **M3 (Pip Companion)** | Pure state-machine reducer tests (`pipStateMachine.ts`) covering all 5 `PipMoodState` transitions, Pigment Drop earn rules, and 14-day absence zero-penalty invariant. | Verify `.riv` state-machine playback + Skia fallback toggle; verify Reduced Motion disables idle bounce loops. |
| **M4 (Affirmations Vault)** | Repository & file-hash (`audioSha256`) unit tests; SOS pin-list MMKV sync tests; doodle vector JSON serialization round-trip. | Record/save/replay `.m4a` voice note on physical iOS/Android in Airplane Mode; verify graceful UI when mic permission is denied. |
| **M5 (SOS Urge Shield)** | Integration test verifying `cache.sos_pinned_ids` renders pinned affirmation immediately and logs `UrgeSession` outcomes (`surfed`, `paused`, `relapsed`). | Stopwatch test from tap on SOS pill to interactive Affirmation + Breathing Halo `< 1.5s`; verify zero network calls during SOS flow. |
| **M6 (Sound Studio)** | Audio preset CRUD tests; sleep timer volume-step curve math test (linear ramp across final `fadeOutSeconds` to `0.0`). | Physical device lock-screen test: verify `Rain + Hearth + Voice Loop` plays seamlessly with screen locked and fades cleanly to pause at timer expiry. |
| **M7 (Micro-Games)** | Harness test verifying 60–90s completion trigger, `UrgeSession` persistence, and bounded vertex buffer pruning in `InkFlowDoodle`. | Launch each of the 4 games in Airplane Mode (`< 2.0s` target); profile 25-bubble `useFrameCallback` loop at `60fps`. |
| **M8 (Google Drive Sync)** | Unit tests for `cryptoEnvelope.ts` (AES-256-GCM round-trip, wrong passphrase auth-tag failure, PBKDF2 salt uniqueness) and `conflictMerge.ts` (2-device LWW, ties broken by `device_id`, tombstone precedence, cumulative drop union). | End-to-end two-device backup/restore test in `appDataFolder`; proxy/Charles/mitmproxy network audit confirming **0 bytes** sent to any non-Google developer endpoint and zero telemetry SDKs in bundle. |

---

## 6. Explicit Privacy Policy & Compliance Summary (Architectural Alignment)

1. **Zero Server Guarantee:** The Rewire Canvas codebase contains **no custom backend API**, **no user account system**, and **no behavioral analytics/telemetry SDKs** (no Firebase Analytics, Mixpanel, Amplitude, or Sentry auto-breadcrumbs).
2. **Scoped Cloud Access:** Google Sign-In requests only `https://www.googleapis.com/auth/drive.appdata` (classified Non-Sensitive by Google OAuth). All snapshots and `.m4a` memos are encrypted client-side with `AES-256-GCM` before upload.
3. **Store Declarations:** Qualifies truthfully for **Apple App Store Privacy Nutrition Label ("Data Not Collected")** and transparent **Google Play Data Safety** (user-initiated encrypted personal Drive backup only, zero developer server collection).
4. **Wellness Disclaimer:** Rewire Canvas is a self-directed habit-tracking, mindfulness, and journaling studio, not a medical device or substitute for licensed clinical addiction or psychiatric care.
