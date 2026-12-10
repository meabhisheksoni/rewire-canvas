# Cartoonistic Painterly Canvas Art & UX Architecture

> **Document Purpose:** End-to-end visual design system, Dribbble-inspired aesthetic benchmark, signature Tick/Cross calendar UX, cartoon companion mechanics, and 7-screen blueprint for a zero-server, local-first habit-rewiring mobile application built in React Native.

---

## 1. Executive Design Vision: "Cartoonistic Painterly Studio"

Most habit-tracking and addiction-recovery apps look like either **sterile dark-mode SaaS dashboards** (neon green streaks on `#0A0A0A`) or **clinical medical intake forms**. Both trigger two fatal psychological reactions in users trying to rewire deep habits like porn addiction, procrastination, or smoking:
1. **Clinical Shame & Surveillance Anxiety:** Sterile UI feels judgmental, reinforcing secrecy and drop-off.
2. **The "What-the-Hell" Streak Collapse:** Rigid unbroken-chain UI makes a single missed day feel like total failure, causing users to abandon the app entirely.

**Our Paradigm — Rewire Canvas:**
Instead of checking boxes in a spreadsheet, the user enters a **warm, cartoonistic painterly studio**—a living digital sketchbook where every day is a tactile brushstroke on cold-press watercolor paper. Tracking becomes an act of *creating art* rather than *policing perfection*.

### Dribbble & Industry Design Benchmarking

Synthesizing top visual and interactive patterns from Dribbble painterly UI concepts (`watercolor-app`, `gouache-illustration`, `hand-drawn`, `cozy-game`, `habit-tracker-ui`, `microinteraction`), cozy wellness case studies (*Finch*, *Kinder World*, *Aloe Bud*), and tactile canvas apps (*Procreate*, *Paper by WeTransfer*, *Tayasui Sketches*):

| Design Dimension | Sterile SaaS / Clinical Trackers | Rewire Canvas (Cartoonistic Painterly Studio) | React Native / Skia Execution Cue |
| :--- | :--- | :--- | :--- |
| **Background Surface** | Flat `#FFFFFF` or pitch-black `#000000` | Pressed cold-press cotton paper (`#F9F4EA`) with subtle organic grain & deckle-edge cards | Procedural Skia noise shader / tileable paper grain overlay at 4–6% opacity |
| **Iconography & Lines** | Uniform 1.5px geometric vector icons | Hand-inked variable-width outlines (`#2C2A35`) + opaque gouache color fills | Pre-baked Lottie/Rive vector strokes + custom Skia `Path` with slight organic jitter |
| **Daily Completion Feedback** | Instant digital checkbox toggle | Tactile **brush-stroke stamp** (✓ or ✗) with wet-ink bleed animation & soft paper thud haptic | Skia `PathDashPathEffect` / trim-path animation (220ms) + `expo-haptics` impact |
| **Progress Visualization** | Punitive streak counter ("Day 0 — Streak Lost!") | **Canvas Painting Evolution**: accumulated ✓ days progressively paint a storybook border illustration | Layered SVG/Skia artwork unlocked by cumulative milestone thresholds (never erased by ✗) |
| **Emotional Anchor** | Cold numbers & red warning badges | Expressive cartoon companion (**Pip the Brush-Fox**) reacting with warmth, cheers, or calm comfort | Interactive Rive/Lottie state-machine character anchored on the canvas corner |
| **Crisis / Urge UI** | Buried 3 menus deep or generic motivational quote | **1-Tap SOS Urge Shield** displaying the user's *own* personal affirmations + haptic wave + 60s games | Zero-auth modal overlay, <1.5s render, oversized thumb-zone trigger |

---

## 2. Design System Tokens: Palette, Typography & Tactile Physics

### 2.1 Organic Pigment Color Palette

Every color is derived from physical gouache pigments mixed on warm paper—avoiding harsh clinical reds or fluorescent neons. We include a **Daylight Studio** default theme and a **Twilight Sketchbook** low-glare theme (crucial for late-night urge spikes and sleep soundscapes).

#### Daylight Studio (Primary Theme)
| Token Name | Hex | Role & Psychological Meaning |
| :--- | :--- | :--- |
| `canvas.paper` | `#F9F4EA` | Primary background (Warm Pressed Cotton; eliminates eye strain) |
| `canvas.card` | `#FFFDF8` | Elevated paper-cut card surface (WCAG-safe opaque backdrop for text) |
| `canvas.parchment` | `#EFE6D5` | Secondary container / recessed calendar well |
| `ink.charcoal` | `#2B2836` | Primary text & hand-drawn ink outlines (softer than `#000`, 12.8:1 contrast on paper) |
| `ink.graphite` | `#645F70` | Secondary labels, dates, timestamps |
| `pigment.emerald` | `#2E8B6E` | **Tick (✓) Primary Ink** — calm growth, clarity, rewiring win |
| `pigment.gold` | `#E8A838` | Milestone sparkle, companion highlights, warm encouragement |
| `pigment.terracotta` | `#D16B54` | **Cross (✗) Sketch Ink** — warm clay/terracotta (trigger awareness, ZERO harsh red alarm) |
| `pigment.indigo` | `#3D5275` | **SOS Urge Shield** anchor — deep grounding calm, thumb-reachable focus |
| `pigment.sage` | `#84A98C` | Breathing wave, soundscape accents, nature strokes |
| `pigment.lavender` | `#9B8EC4` | Sleep studio, evening wind-down, magical chimes |

#### Twilight Sketchbook (Night / Urge-Safe Low-Glare Mode)
| Token Name | Hex | Role |
| :--- | :--- | :--- |
| `night.paper` | `#1C1B24` | Warm indigo-charcoal night paper (never harsh OLED `#000000`) |
| `night.card` | `#262432` | Elevated sketchbook sheet |
| `night.ink` | `#F2ECE1` | Warm cream chalk/ink text |
| `night.emerald` | `#4FB894` | Luminous gouache tick on dark paper |
| `night.terracotta` | `#E08670` | Gentle chalk terracotta cross |
| `night.shield` | `#5E81AC` | Moonlit indigo Urge Shield |

> **WCAG Contrast Rule:** Painterly washes and watercolor bleeds are strictly restricted to decorative borders, illustrations, and stamp backings. All readable body copy, button labels, and date numerals sit directly on solid `canvas.card` (`#FFFDF8`) or `canvas.paper` (`#F9F4EA`) surfaces to guarantee ≥ 4.5:1 contrast.

### 2.2 Typography Pairing

1. **Display / Hand-Lettered Headers:** *Fraunces Soft* or *Fredoka* / *Caveat Brush* (for month headers like *"December Canvas"*, companion speech bubbles, and affirmation quotes). Gives artisanal storybook warmth.
2. **UI & Calendar Numerals:** *Plus Jakarta Sans* or *Nunito* (Rounded, friendly, tabular numerals `fontVariant: ['tabular-nums']` so date columns stay crisp and aligned under hand-drawn art).
3. **Personal Affirmations / Journaling Body:** *Lora* (warm editorial serif) or *Nunito Regular* for effortless reading during high-stress urge moments.

### 2.3 Motion & Tactile Haptic Guidelines

- **Spring Curves (No Linear UI):** Every card lift, stamp press, and bottom-sheet open uses physical paper spring physics (`damping: 16, stiffness: 180, mass: 0.9`).
- **Tactile Stamp Sequence (✓ / ✗):**
  1. `0ms`: Finger press slightly compresses the date tile (`scale: 0.94`) with a soft `ImpactFeedbackStyle.Light`.
  2. `60ms`: Release expands a gouache ink blot (`scale: 0.6 -> 1.08 -> 1.0`) while the brush stroke draws across `180ms`.
  3. `200ms`: `NotificationFeedbackType.Success` (for ✓) or soft `ImpactFeedbackStyle.Soft` (for ✗), accompanied by optional muted paper-brush foley sound.
- **Sustained Hold Haptics (SOS Mode):** Mimics a slowing heartbeat (`60 BPM -> 48 BPM`) using subtle rhythmic haptic pulses during urge-surfing holds.

---

## 3. Signature Core UX: The Painterly Tick (✓) / Cross (✗) Calendar

> Directly answers the core requirement: *"Main calendar ke andar cross laga sakun ya tick laga sakun har ek date ke niche. Aur design is application ka artistic hona chahiye, jaise canvas ke upar painting ho."*

### 3.1 Visual Anatomy of the Monthly Canvas Sheet

The calendar is not a flat grid—it is an **illustrated sketchbook page** framed by evolving cartoon artwork:

1. **Top Habit Palette Bar:** Horizontal row of clickable **Gouache Paint Jars** representing tracked habits:
   - `[🎨 All]` `[🛡️ No Porn]` `[⚡ Focus / Anti-Procrastination]` `[🌿 Smoke-Free]` `[+ Add]`
   - Tapping a jar dips the active brush into that habit's pigment and filters the calendar stamps instantly.
2. **Painted Month Banner:** Hand-lettered month title (e.g., *"December Canvas"*) + subtle recovery metric pill (`18 Clear Days · 4 Trigger Notes` — framed positively, never `"Streak: 0"`).
3. **The Calendar Grid (Date Above, Stamp Directly Below):**
   - Each date cell has two distinct visual zones:
     - **Top Zone:** Crisp, legible date numeral (`1`..`31`), with today's date circled in a hand-drawn gold pencil loop.
     - **Bottom Zone ("Har Ek Date Ke Niche"):** Dedicated **Painterly Stamp Well**—a faint circular sketchbook indentation waiting to be painted with a **✓** or **✗** (or an optional tiny pigment dot if a trigger note is attached).
4. **Canvas Painting Evolution Frame (Surrounding Artwork):**
   - Wrapping around the top, sides, and bottom margin of the calendar grid is a **Living Studio Mural** (e.g., a cozy treehouse/atelier garden that comes alive as the user accumulates ✓ stamps).

### 3.2 Tactile Interaction Mechanics (Zero-Friction 3-Second Check-In)

| User Gesture on Any Date Cell | Behavior & Visual Result | Psychological Design Intent |
| :--- | :--- | :--- |
| **Single Tap** (on empty/today slot) | Pops a **mini floating 2-brush radial pill** right above the finger: **[ ✓ Painted ]** vs **[ ✗ Trigger ]** (or cycles `Empty → ✓ → ✗` with undo toast). | Guarantees deliberate choice between ✓ and ✗ in under 2 seconds without opening a separate form. |
| **Selecting ✓ (Rewire Win)** | Draws an organic, textured **Emerald/Gold Brush Tick** directly under the date numeral + subtle watercolor bloom + companion cheers. | Celebrates neural rewiring with tactile satisfaction. |
| **Selecting ✗ (Trigger Awareness)** | Draws a gentle **Terracotta/Charcoal Sketch Cross** under the date numeral + prompts an *optional, skippable* 1-tap tag (`Boredom`, `Stress`, `Late Night`, `Social`). | **Zero Shame Reframe:** ✗ is framed as *mapping the trigger pattern* ("Brain data captured!"), never moral failure or lost progress. |
| **Long-Press (450ms)** on any date | Opens the **Date Sketch Card** bottom sheet: adjust ✓/✗ per habit, slide a 1–5 **Urge Intensity Pigment Bar**, attach a 1-tap note or voice reflection. | Keeps the main calendar airy while giving deep journaling power when desired. |

### 3.3 Canvas Painting Evolution (Progressive Living Art)

Unlike fragile streaks that reset to zero, the **Canvas Painting Evolution** is *cumulative and non-destructive* across each month:

- **Stage 0 (Days 0–2): Pencil Under-Drawing** — Light graphite sketch lines of hills, studio windows, and potted plants frame the calendar.
- **Stage 1 (3+ ✓ Days): First Watercolor Wash** — Warm morning sky and sage meadow washes bleed into the margins.
- **Stage 2 (7+ ✓ Days): Gouache Botanicals & Details** — Cartoon trees, glowing lanterns, and floating paintbrushes fill the border.
- **Stage 3 (15+ ✓ Days): Vibrant Studio Life** — Butterflies, warm sunlit window beams, and animated sparkles bring the canvas alive.
- **Stage 4 (24+ ✓ Days): Masterpiece Frame & Gallery Archival** — A hand-inked gold-leaf frame completes the month, and the finished calendar painting is saved permanently to the user's **Monthly Gallery Wall**.
- **Crucial Anti-Shame Rule:** Stamping **✗** *never* erases paint or wilts the artwork. It simply adds a small thoughtful pencil cloud or campfire spark in the reflection log—preserving 100% of the user's hard-earned visual progress.

---

## 4. The Cartoon Companion Element ("Human Engaging Element")

> Informed by *Finch* (proxy-care empathy) and *Kinder World* (zero-punishment warmth), the companion gives the app a heartbeat without turning recovery into a stressful Tamagotchi chore.

### 4.1 Meet **"Pip" — The Studio Brush-Fox**

- **Visual Design:** A chunky, expressive cartoon fox/red-panda studio buddy with soft ink outlines, a tiny paint-splattered apron, and a fluffy tail shaped like a round watercolor brush whose tip changes color to match the user's active habit pigment.
- **Placement:** Lives directly on the bottom-right corner of the Home Canvas (perched on the calendar border) and transforms contextually inside the SOS Shield and Sleep Studio.
- **Human-Engaging Voice:** Short, warm, non-preachy speech bubbles (1–2 sentences max) that pull from *both* gentle studio encouragement and the user's own stored Personal Affirmations.

### 4.2 Emotional & Animation State Machine

| State | Trigger Event | Visual Animation & Expression | Companion Behavior / Dialogue Example |
| :--- | :--- | :--- | :--- |
| **`CALM_PAINTING`** | Default idle state on Home Canvas | Gently dips tail-brush on a miniature palette, blinks slowly, ears twitch | *"Quiet brush, steady mind. Ready whenever you are."* |
| **`CHEERING`** | User stamps **✓** under a date | Joyful spring hop, tail flicks golden gouache sparkles onto the border | *"Another brushstroke on your canvas! Future-you is smiling."* |
| **`COMFORTING_CURIOUS`** | User stamps **✗** under a date | Sits softly with a warm mug of tea, tilts head with gentle curious eyes (zero frown/anger) | *"Tough wave today? Let's note what sparked it—no judgment, just data."* |
| **`SHIELDING`** | User taps **SOS Urge Shield** | Pulls up a glowing translucent watercolor dome/umbrella over the screen; breathes slowly in sync with the wave | *"I've got the umbrella up. Stay with me for 60 seconds—read what you wrote for yourself."* |
| **`SLEEPING`** | Sleep Soundscapes / Bedtime Timer active | Curled up under a patchwork quilt in Twilight mode; soft rising/falling chest + tiny floating Zzz doodles | *(Silent visual calm; dims gently as sleep timer fades out audio)* |

### 4.3 Intrinsic Bonding & Zero-Manipulation Progression

- **Earned Studio Accessories (No Pay-to-Heal):** Every ✓ stamp, every completed Urge-Surf session, and every saved Affirmation earns **Pigment Drops** (gentle internal milestone tokens).
- **Unlockables:** Cozy berets, vintage glasses, new companion brush styles, seasonal paper textures (e.g., *Monsoon Rain Paper*, *Sakura Sketchbook*, *Starry Midnight Canvas*).
- **Zero Punitive Decay:** If a user disappears for 14 days, Pip does *not* get sick, angry, or run away. Pip is simply asleep by the easel and wakes up warmly: *"I kept your paints fresh while you were away."*

---

## 5. End-to-End Screen & Flow Blueprint (7 Core Screens)

### Information Architecture & Navigation

```
┌──────────────────────────────────────────────────────────┐
│                 GLOBAL PERSISTENT ACCESS                 │
│  [1-Tap SOS Urge Shield Pill] (Always thumb-reachable)   │
└──────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
  [1. Canvas Home]   [2. Affirmations]   [3. Sound & Games]
  (✓/✗ Calendar +    (Personal Vault:    (Sound Studio +
   Pip Companion +    Text/Doodle/Voice)  60s Micro-Games)
   Evolution Art)
                            │
                            ▼
                    [4. Privacy Vault]
                 (Local DB + Google Drive)
```

*Bottom Dock (4 Painterly Sketch Tabs):* **Canvas** (Home) · **Vault** (Affirmations) · **Studio** (Sounds & Games) · **Privacy** (Backup & Insights) — plus the raised centered/floating **SOS Urge Shield** button.

---

### Screen 1: Onboarding ("Your Private Studio")

**Goal:** Establish 100% trust (zero account, zero server) and emotional investment in < 60 seconds.

```
+------------------------------------------+
|  ~  Warm Pressed Cotton Canvas  ~        |
|                                          |
|     ( Illustrated Padlock + Brush )      |
|                                          |
|   "Your mind. Your canvas. Zero servers."|
|   Everything stays on your phone and     |
|   your own Google Drive—never ours.      |
|                                          |
|   Step 1: What are we rewiring?          |
|   [🛡️ Porn-Free]  [⚡ Procrastination]   |
|   [🌿 Smoke-Free] [+ Custom Habit]       |
|                                          |
|   Step 2: Meet your studio buddy         |
|   ( Pip waving with paintbrush tail )    |
|   Name: [ Pip___________________ ]       |
|                                          |
|   Step 3: One note to future-you         |
|   (Shown first when an urge hits!)       |
|   [ "I deserve clear mornings..."    ]   |
|   [ 🎙️ Or record 10s voice memo ]        |
|                                          |
|      [  Open My Canvas  ->  ]            |
+------------------------------------------+
```

- **Flow Steps:**
  1. **Zero-Account Privacy Pledge** (skips email/password entirely).
  2. **Habit Pigment Selection** (Porn Recovery, Anti-Procrastination, Smoking, or Custom — assigns a distinct gouache color).
  3. **Companion Naming & Greeting** (creates immediate emotional bond).
  4. **First Personal Affirmation Seed** (ensures the SOS Urge Shield is already personalized from Day 1).

---

### Screen 2: Home Canvas Calendar (Centerpiece Screen)

**Goal:** Instant visual clarity of the month + 3-second daily **✓ / ✗** painting directly under every date.

```
+------------------------------------------+
| [🎨 All] [🛡️ Porn] [⚡ Focus] [🌿 Smoke] |
+------------------------------------------+
|  ~*~  December Canvas  ~*~      [18 ✓]   |
|  (Watercolor foliage & lantern border)   |
|                                          |
|   M    T    W    T    F    S    S        |
|  ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐     |
|  │ 1│ │ 2│ │ 3│ │ 4│ │ 5│ │ 6│ │ 7│     |
|  │ ✓│ │ ✓│ │ ✗│ │ ✓│ │ ✓│ │ ✓│ │( )│<Today
|  └──┘ └──┘ └──┘ └──┘ └──┘ └──┘ └──┘     |
|       ┌─────────────────┐                |
|       │  [ ✓ ]   [ ✗ ]  │ <- Quick-Stamp |
|       └─────────────────┘    Popover     |
|  ...weeks 2–4 with evolving border art...|
|                                          |
|  +-----------------------------+  /\_/\  |
|  | "Steady steps paint big     | ( o.o ) |
|  |  worlds." — Pip             |  > 🎨 < |
|  +-----------------------------+         |
+------------------------------------------+
| [Canvas] [Vault] (🛡️ SOS) [Studio] [Safe]|
+------------------------------------------+
```

- **Key Components:**
  - **Date Cell Anatomy:** `44x56dp` minimum tap target; top 40% displays tabular date number; bottom 60% renders the Skia hand-drawn **✓** (Emerald) or **✗** (Terracotta) or subtle dashed outline for today's pending stamp.
  - **Floating Quick-Stamp Pill:** Tapping today (or any date) opens a tactile 2-button brush popover right at the thumb: `[ ✓ Painted ]` and `[ ✗ Trigger ]` + `[ 📝 Note ]`.
  - **Widget & Quick-Tile Companion:** Optional Android/iOS Home Screen widget showing today's mini canvas + 1-tap launch straight into SOS Shield.

---

### Screen 3: SOS Urge Shield Modal (1-Tap Panic Intervention)

> **"Jisse aapko jab feeling aaye of bad habits toh aap unko dekhein"** — The moment an urge hits, the user sees *their own words/voice* before anything else.

**Goal:** Interrupt autopilot craving in < 1.5 seconds with zero cognitive friction.

```
+------------------------------------------+
|  (Twilight Indigo Watercolor Wash)   [X] |
|                                          |
|         /\_/\   "Umbrella's up.          |
|        ( ^.^ )   Breathe with me."       |
|       (  🛡️  )                           |
|                                          |
|  ┌────────────────────────────────────┐  |
|  │  YOUR OWN REMINDER (Pinned)        │  |
|  │  "Remember why you started: clear  │  |
|  │   head, real energy, zero regret." │  |
|  │  [ ▶ Play My 12s Voice Memo ]      │  |
|  │  [ ↻ Next Personal Card ]          │  |
|  └────────────────────────────────────┘  |
|                                          |
|     ╭────────────────────────────╮       |
|     │   HOLD TO SURF THE WAVE    │       |
|     │   (Gently pulsing 60s      │       |
|     │    ink-wave & heartbeat)   │       |
|     ╰────────────────────────────╯       |
|                                          |
|  Redirect right now:                     |
|  [ 🎨 60s Micro-Game ] [ 🌧️ Calm Sound ] |
|                                          |
|  [ ✓ The urge passed — Paint a Win ]     |
+------------------------------------------+
```

- **UX Rules for High-Stress Craving:**
  - **No menus, no settings, no guilt text.**
  - **User's Own Affirmation First:** Displays pinned Text Card, Hand-Drawn Doodle Card, or 1-tap Voice Memo recorded by the user in a calm state.
  - **Hold-to-Surf Anchor:** Touching and holding the breathing wave triggers soothing rhythmic haptics (`4s inhale → 4s hold → 6s exhale`) while a watercolor tide rises and recedes.
  - **1-Tap Redirection:** Direct buttons to launch a 60-second Micro-Game or Calming Soundscape, and a celebratory **"The urge passed — Paint a Win"** button that logs an urge-victory milestone (even extra encouragement on top of the daily ✓).

---

### Screen 4: Personal Affirmations Vault

> **"Aap khud ko kya affirmation de rahe hain"** — A personal, customizable gallery of self-authored anchors.

```
+------------------------------------------+
|  My Affirmation Cards          [+ Create]|
+------------------------------------------+
|  Filter: [All] [Pinned to SOS] [Voice]   |
|                                          |
|  ┌────────────────────────────────────┐  |
|  │ 📌 PINNED FOR URGE MOMENTS         │  |
|  │ "Porn steals tomorrow's focus for  │  |
|  │  5 minutes of fog. Walk away now." │  |
|  │ Tag: #LateNight    [▶ Voice 0:14]  │  |
|  └────────────────────────────────────┘  |
|                                          |
|  ┌─────────────────┐ ┌────────────────┐  |
|  │ (Hand-drawn     │ │ "Do 5 minutes  │  |
|  │  doodle card:   │ │  only—start    │  |
|  │  rising sun +   │ │  messy, finish │  |
|  │  'Keep Going!') │ │  proud."       │  |
|  │ #SelfCompassion │ │ #Procrastin.   │  |
|  └─────────────────┘ └────────────────┘  |
+------------------------------------------+
```

- **3 Card Formats (All Stored Locally + Synced via Drive):**
  1. **Ink Note Card:** Text affirmation on textured deckle-edge paper with habit/trigger tag (`#LateNight`, `#Boredom`, `#WorkFocus`).
  2. **Finger-Doodle Card:** Built-in mini Skia canvas (3 brushes, 6 gouache colors) so users can literally *draw* a reminder or mascot doodle for themselves.
  3. **Self-Voice Memo:** 10–30 second audio note recorded by the user (research shows hearing your *own* calm voice disrupts impulsive rationalization far better than generic quotes).
- **Pin-to-SOS Toggle:** Users choose which cards rotate to the very top of Screen 3 (SOS Urge Shield).

---

### Screen 5: Sound Studio (Affirmation, Magical & Sleep Soundscapes)

**Goal:** Dual-purpose audio sanctuary—calming nervous-system regulation + anti-procrastination focus + sleep wind-down.

```
+------------------------------------------+
|  Sound Studio           [🌙 Sleep Timer] |
|  [ Affirmations ] [ Magical ] [ Sleep ]  |
+------------------------------------------+
|  Now Playing: "Forest Atelier Rain"      |
|  ┌────────────────────────────────────┐  |
|  │   /\_/\   (Cozy Sleeping Pip)      │  |
|  │  ( -.- ) zZ  ~ ~ ~ ~ ~ ~ ~ ~ ~     │  |
|  └────────────────────────────────────┘  |
|                                          |
|  Tactile Ambient Mixer (Gouache Sliders) |
|  🌧️ Soft Paper Rain   [======●----] 62%  |
|  🔥 Studio Hearth     [===●-------] 30%  |
|  ✨ Magical Chimes    [====●------] 40%  |
|  🎙️ My Voice Loop     [●----------] Off  |
|                                          |
|  Quick Presets:                          |
|  [✨ Focus Chime 25m] [🌙 Deep Sleep 45m]|
|  [🧘 Urge Calm 5m]                       |
+------------------------------------------+
```

- **3 Curated Audio Modes:**
  1. **Affirmation Loops:** Plays the user's recorded voice affirmations softly over warm ambient pads at configurable intervals (e.g., every 30s) for subconscious rewiring or morning priming.
  2. **Magical Chimes & Focus Sounds:** Crystal singing bowls, gentle wind chimes, and steady rain/brown-noise focus blocks (25m Pomodoro tie-in for **Procrastination** recovery).
  3. **Sleep Soundscapes:** Multi-track ambient mixer (Rain on Glass, Fireplace Crackles, Night Crickets, Warm Drone) with an illustrated rotary **Sleep Timer Dial** (`15m / 30m / 45m / 60m` with smooth 30-second fade-out) and automatic **Twilight Sketchbook** dimming.

---

### Screen 6: Urge-Surfing Micro-Games Gallery

**Goal:** Short, tactile, 60-second canvas micro-games that occupy visual-spatial working memory and fine motor control—scientifically proven to flatten acute craving spikes without infinite-scroll addiction.

```
+------------------------------------------+
|  60-Second Canvas Games                  |
|  "Give your hands something gentle to do"|
+------------------------------------------+
|  ┌─────────────────┐ ┌────────────────┐  |
|  │ 🌊 Gouache      │ │ ✨ Ink         │  |
|  │    Ripple Wash  │ │   Constellation│  |
|  │ Tap water drops │ │ Connect stars  │  |
|  │ to paint ripples│ │ 5-4-3-2-1 calm │  |
|  │ [ Play 60s ]    │ │ [ Play 60s ]   │  |
|  └─────────────────┘ └────────────────┘  |
|  ┌─────────────────┐ ┌────────────────┐  |
|  │ 🏮 Lantern      │ │ 🧹 Sketchbook  │  |
|  │    Breath Float │ │    Zen Sweep   │  |
|  │ Hold to inflate │ │ Wipe away fog  │  |
|  │ & lift lanterns │ │ to reveal art  │  |
|  │ [ Play 60s ]    │ │ [ Play 60s ]   │  |
|  └─────────────────┘ └────────────────┘  |
+------------------------------------------+
```

1. **Gouache Ripple Wash:** User taps anywhere on a wet watercolor canvas; each tap blooms concentric translucent gouache rings that softly blend and chime harmonically. Zero score, pure sensory soothing.
2. **Ink Constellation Connect (5-4-3-2-1 Spatial Grounding):** Scattered twinkling ink dots appear on twilight paper; dragging a brush stroke connects them into a hidden cartoon constellation (e.g., Pip's teapot or a crescent moon) while gently prompting real-world grounding.
3. **Lantern Breath Float:** Press-and-hold inflates a warm hand-drawn paper lantern (`4s inhale`), release sends it drifting into the night sky (`6s exhale`). 6 lanterns = 1 minute of physiological down-regulation.
4. **Sketchbook Zen Sweep:** Screen starts covered in swirling charcoal "fog"; wiping with a finger clears the fog with tactile brush strokes to uncover a randomized cozy cartoon illustration underneath.
- **Anti-Addiction Design Guardrail:** Every game ends cleanly at 60–90 seconds with a gentle *"How does the wave feel now?"* check-in—never endless levels or loot loops.

---

### Screen 7: Privacy & Backup Vault

**Goal:** Radical transparency—making the "no developer server" promise visible, verifiable, and effortless.

```
+------------------------------------------+
|  Privacy & Backup Vault                  |
+------------------------------------------+
|  ┌────────────────────────────────────┐  |
|  │ 🔒 100% LOCAL-FIRST STORAGE        │  |
|  │ • Developer Server Data: 0 Bytes   │  |
|  │ • Account / Tracking ID: None      │  |
|  │ • Stored Locally: 42 Check-ins,    │  |
|  │   7 Affirmations, 3 Voice Memos    │  |
|  └────────────────────────────────────┘  |
|                                          |
|  Google Drive Personal Backup            |
|  Status: ● Connected (yourname@gmail)    |
|  Scope: Hidden `appDataFolder` only      |
|  Last Sync: Today, 9:14 PM               |
|  [ ☁️ Backup Now ]   [ 📥 Restore ]      |
|                                          |
|  App Lock & Discretion                   |
|  [ Biometric / PIN Lock        (ON) ]    |
|  [ Discreet App Icon: "Sketchbook" ]     |
|                                          |
|  [ 📄 Export JSON / PDF Art Journal ]    |
|  [ 🛡️ Read Plain-English Privacy Policy] |
|  [ 🗑️ Wipe All Local & Drive Data ]      |
+------------------------------------------+
```

- **Trust Features Highlighted:**
  - Explicit readout showing **0 Bytes on Developer Servers** and explaining Google Drive's isolated `appDataFolder` scope (the app cannot see any other files in the user's Drive).
  - **Biometric / PIN Lock** + **Discreet App Icon/Title** option (e.g., appears as *"Canvas Notes"* or *"Brush Studio"* on the home screen—a top-requested privacy feature for addiction recovery).
  - **1-Tap Export & Art Print:** Export monthly painted calendars as high-res PNG/PDF keepsakes or JSON data backups.

---

## 6. Two Core Flow Budgets (Speed vs. Depth)

### Flow A: The 3-Second Daily Check-In (Habit Loop)
1. **0.0s:** User taps app icon (or Home Widget) → lands directly on **Home Canvas Calendar** (zero splash ad, zero login wall).
2. **1.0s:** User taps today's blank slot directly beneath today's date → floating **[ ✓ ] / [ ✗ ]** brush pill pops under thumb.
3. **2.2s:** User taps **✓** (or **✗**) → Skia brush-stroke animates, haptic thud fires, **Pip** cheers (or comforts calmly), and Canvas Painting Evolution advances.
4. **3.0s:** Done. User can close the app feeling proud, or optional long-press to log a quick trigger/mood tag.

### Flow B: The 1-Tap SOS Urge Shield (Crisis Loop)
1. **0.0s:** Urge hits → User taps persistent **SOS Shield** button (or Home Screen Widget shortcut).
2. **0.8s:** **SOS Urge Shield Modal** opens in Twilight Indigo mode. Pip raises the glowing shield; user's **own pinned Personal Affirmation / Voice Memo** is immediately visible and playable.
3. **10s–70s:** User holds the **Wave Anchor** for 60s or taps straight into **Gouache Ripple Wash / Sound Studio**.
4. **75s:** User taps **"The urge passed — Paint a Win"**, locking in self-efficacy and returning peacefully to the Canvas.
