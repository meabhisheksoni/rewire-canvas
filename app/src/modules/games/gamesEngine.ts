import { DAYLIGHT_TOKENS } from '../../theme/tokens.ts';
import type { UrgeOutcome, UrgeSession } from '../core/types.ts';

export type MicroGameId =
  | 'breath_canvas'
  | 'bubble_pop'
  | 'ink_doodle'
  | 'dot_dash';

export const DEFAULT_GAME_DURATION_SEC = 60;
export const FULL_ROUND_PIGMENT_DROPS = 25;
export const PARTIAL_SURFED_PIGMENT_DROPS = 10;
export const PARTIAL_MIN_DURATION_SEC = 20;

export interface MicroGameMeta {
  id: MicroGameId;
  title: string;
  tagline: string;
  durationSec: number;
  accentHex: string;
  mechanicLabel: string;
}

export const MICRO_GAMES_CATALOG: readonly MicroGameMeta[] = [
  {
    id: 'breath_canvas',
    title: 'Breath Canvas',
    tagline: 'Paint a 4-7-8 watercolor mandala with your breath',
    durationSec: DEFAULT_GAME_DURATION_SEC,
    accentHex: DAYLIGHT_TOKENS.pigment.emerald,
    mechanicLabel: '4-7-8 Mandala',
  },
  {
    id: 'bubble_pop',
    title: 'Urge Bubble Pop',
    tagline: 'Pop drifting urge bubbles into calming ink splashes',
    durationSec: DEFAULT_GAME_DURATION_SEC,
    accentHex: DAYLIGHT_TOKENS.pigment.indigo,
    mechanicLabel: 'Tactile Physics',
  },
  {
    id: 'ink_doodle',
    title: 'Ink Flow Doodle',
    tagline: 'Smooth zen brushstrokes that gently fade into paper',
    durationSec: DEFAULT_GAME_DURATION_SEC,
    accentHex: DAYLIGHT_TOKENS.pigment.gold,
    mechanicLabel: 'Zen Brushpad',
  },
  {
    id: 'dot_dash',
    title: 'Focus Dot Dash',
    tagline: 'Catch shrinking painted dots to reset visual focus',
    durationSec: DEFAULT_GAME_DURATION_SEC,
    accentHex: DAYLIGHT_TOKENS.pigment.terracotta,
    mechanicLabel: 'Visuospatial Dash',
  },
] as const;

export interface CompleteGameSessionInput {
  gameId: MicroGameId;
  habitId?: string | null;
  elapsedSec: number;
  completedFullRound: boolean;
  score?: number;
  outcomeOverride?: UrgeOutcome;
  sessionId?: string;
  revision?: number;
  now?: number;
}

export interface CompletedGameResult {
  session: UrgeSession;
  pigmentDropsAwarded: number;
  completedFullRound: boolean;
  score: number;
}

/**
 * Unified completion handler for all 4 urge-surfing micro-games.
 * Awards +25 Pigment Drops on full 60s completion, +10 if exited >= 20s, and 0 under 20s.
 */
export function completeGameSession(
  input: CompleteGameSessionInput
): CompletedGameResult {
  const now = input.now ?? Date.now();
  const durationSec = Math.max(0, Math.round(input.elapsedSec));
  const fullWin =
    input.completedFullRound || durationSec >= DEFAULT_GAME_DURATION_SEC;

  let outcome: UrgeOutcome;
  if (input.outcomeOverride) {
    outcome = input.outcomeOverride;
  } else if (fullWin) {
    outcome = 'surfed';
  } else {
    outcome = 'paused';
  }

  let pigmentDropsAwarded = 0;
  if (outcome === 'relapsed') {
    pigmentDropsAwarded = 0;
  } else if (fullWin) {
    pigmentDropsAwarded = FULL_ROUND_PIGMENT_DROPS;
  } else if (durationSec >= PARTIAL_MIN_DURATION_SEC) {
    pigmentDropsAwarded = PARTIAL_SURFED_PIGMENT_DROPS;
  }

  const session: UrgeSession = {
    id:
      input.sessionId ??
      `urge_${input.gameId}_${now}_${Math.floor(Math.random() * 10_000)}`,
    habitId: input.habitId ?? null,
    toolUsed: input.gameId,
    durationSec,
    outcome,
    createdAt: now,
    revision: input.revision ?? 1,
    updatedAt: now,
  };

  return {
    session,
    pigmentDropsAwarded,
    completedFullRound: fullWin,
    score: input.score ?? 0,
  };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function createSeededRng(seed = 42): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// ============================================================================
// 1. Breath Canvas Engine (60s 4-7-8 Guided Breathing Mandala Painter)
// ============================================================================

export type BreathPhase = 'inhale' | 'hold' | 'exhale';

export const BREATH_478_SEC = {
  inhale: 4,
  hold: 7,
  exhale: 8,
} as const;

export const BREATH_CYCLE_SEC =
  BREATH_478_SEC.inhale + BREATH_478_SEC.hold + BREATH_478_SEC.exhale; // 19s

export interface BreathCanvasSnapshot {
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  phase: BreathPhase;
  phaseProgress: number; // 0..1 within current phase
  phaseRemainingSec: number;
  mandalaScale: number; // 0.38 .. 1.0
  shimmerIntensity: number; // 0..1 (peaks on hold)
  petalCount: number;
  paintedRings: number;
  cyclesCompleted: number;
  isCompleted: boolean;
}

export class BreathCanvasEngine {
  private readonly durationSec: number;
  private elapsedSec = 0;
  private lastCycleIndex = 0;
  private lastPhase: BreathPhase = 'inhale';

  constructor(durationSec = DEFAULT_GAME_DURATION_SEC) {
    this.durationSec = Math.max(19, durationSec);
  }

  reset(): void {
    this.elapsedSec = 0;
    this.lastCycleIndex = 0;
    this.lastPhase = 'inhale';
  }

  step(dtSec: number): { snapshot: BreathCanvasSnapshot; phaseChanged: boolean } {
    if (dtSec > 0 && this.elapsedSec < this.durationSec) {
      this.elapsedSec = Math.min(this.durationSec, this.elapsedSec + dtSec);
    }
    const snapshot = this.getSnapshot();
    const phaseChanged =
      snapshot.phase !== this.lastPhase ||
      snapshot.cyclesCompleted !== this.lastCycleIndex;
    this.lastPhase = snapshot.phase;
    this.lastCycleIndex = snapshot.cyclesCompleted;
    return { snapshot, phaseChanged };
  }

  getSnapshot(): BreathCanvasSnapshot {
    const cyclesCompleted = Math.floor(this.elapsedSec / BREATH_CYCLE_SEC);
    const inCycle = this.elapsedSec % BREATH_CYCLE_SEC;

    let phase: BreathPhase;
    let phaseProgress: number;
    let phaseRemainingSec: number;
    let mandalaScale: number;
    let shimmerIntensity: number;

    if (inCycle < BREATH_478_SEC.inhale) {
      phase = 'inhale';
      phaseProgress = clamp01(inCycle / BREATH_478_SEC.inhale);
      phaseRemainingSec = Math.ceil(BREATH_478_SEC.inhale - inCycle);
      mandalaScale = 0.38 + 0.62 * phaseProgress;
      shimmerIntensity = 0.25 * phaseProgress;
    } else if (inCycle < BREATH_478_SEC.inhale + BREATH_478_SEC.hold) {
      phase = 'hold';
      const holdElapsed = inCycle - BREATH_478_SEC.inhale;
      phaseProgress = clamp01(holdElapsed / BREATH_478_SEC.hold);
      phaseRemainingSec = Math.ceil(BREATH_478_SEC.hold - holdElapsed);
      mandalaScale = 1.0;
      shimmerIntensity = 0.6 + 0.4 * Math.sin(phaseProgress * Math.PI);
    } else {
      phase = 'exhale';
      const exhaleElapsed =
        inCycle - BREATH_478_SEC.inhale - BREATH_478_SEC.hold;
      phaseProgress = clamp01(exhaleElapsed / BREATH_478_SEC.exhale);
      phaseRemainingSec = Math.ceil(BREATH_478_SEC.exhale - exhaleElapsed);
      mandalaScale = 1.0 - 0.56 * phaseProgress;
      shimmerIntensity = 0.3 * (1 - phaseProgress);
    }

    const isCompleted = this.elapsedSec >= this.durationSec;
    const paintedRings = Math.min(6, cyclesCompleted + (phase === 'exhale' && phaseProgress > 0.5 ? 1 : 0));
    const petalCount = Math.min(12, 6 + cyclesCompleted * 2);

    return {
      elapsedSec: this.elapsedSec,
      durationSec: this.durationSec,
      remainingSec: Math.max(0, Math.ceil(this.durationSec - this.elapsedSec)),
      phase,
      phaseProgress,
      phaseRemainingSec: Math.max(1, phaseRemainingSec),
      mandalaScale,
      shimmerIntensity,
      petalCount,
      paintedRings,
      cyclesCompleted,
      isCompleted,
    };
  }
}

// ============================================================================
// 2. Urge Bubble Pop Engine (Buoyant Watercolor Bubbles + Combo Tracker)
// ============================================================================

export interface UrgeBubble {
  id: number;
  x: number;
  y: number;
  radius: number;
  vy: number;
  wobblePhase: number;
  wobbleSpeed: number;
  colorHex: string;
}

export interface BubblePopParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  colorHex: string;
  life: number; // 1.0 -> 0.0
}

export interface BubblePopSnapshot {
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  bubbles: UrgeBubble[];
  particles: BubblePopParticle[];
  poppedCount: number;
  combo: number;
  bestCombo: number;
  score: number;
  isCompleted: boolean;
}

const BUBBLE_COLORS = [
  DAYLIGHT_TOKENS.pigment.indigo,
  DAYLIGHT_TOKENS.pigment.emerald,
  DAYLIGHT_TOKENS.pigment.lavender,
  DAYLIGHT_TOKENS.pigment.gold,
  DAYLIGHT_TOKENS.pigment.sage,
] as const;

export class BubblePopEngine {
  private width: number;
  private height: number;
  private readonly durationSec: number;
  private readonly targetBubbleCount: number;
  private readonly rng: () => number;

  private bubbles: UrgeBubble[] = [];
  private particles: BubblePopParticle[] = [];
  private nextId = 1;
  private elapsedSec = 0;
  private poppedCount = 0;
  private combo = 0;
  private bestCombo = 0;
  private score = 0;
  private timeSinceLastPopSec = 0;

  constructor(options?: {
    width?: number;
    height?: number;
    durationSec?: number;
    targetBubbleCount?: number;
    seed?: number;
  }) {
    this.width = options?.width ?? 360;
    this.height = options?.height ?? 480;
    this.durationSec = options?.durationSec ?? DEFAULT_GAME_DURATION_SEC;
    this.targetBubbleCount = options?.targetBubbleCount ?? 18;
    this.rng = createSeededRng(options?.seed ?? 108);
    this.populateInitialBubbles();
  }

  setBounds(width: number, height: number): void {
    if (width > 40 && height > 40) {
      this.width = width;
      this.height = height;
    }
  }

  reset(): void {
    this.bubbles = [];
    this.particles = [];
    this.elapsedSec = 0;
    this.poppedCount = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.score = 0;
    this.timeSinceLastPopSec = 0;
    this.populateInitialBubbles();
  }

  step(dtSec: number): BubblePopSnapshot {
    if (dtSec <= 0) return this.getSnapshot();

    if (this.elapsedSec < this.durationSec) {
      this.elapsedSec = Math.min(this.durationSec, this.elapsedSec + dtSec);
    }

    this.timeSinceLastPopSec += dtSec;
    if (this.timeSinceLastPopSec > 2.5) {
      this.combo = 0;
    }

    const isCompleted = this.elapsedSec >= this.durationSec;

    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      const b = this.bubbles[i];
      b.y -= b.vy * dtSec;
      b.wobblePhase += b.wobbleSpeed * dtSec;
      b.x = Math.max(
        b.radius + 6,
        Math.min(
          this.width - b.radius - 6,
          b.x + Math.sin(b.wobblePhase) * 24 * dtSec
        )
      );

      if (b.y < -b.radius) {
        if (isCompleted) {
          this.bubbles.splice(i, 1);
        } else {
          this.respawnBubbleAtBottom(b);
        }
      }
    }

    if (!isCompleted) {
      while (this.bubbles.length < this.targetBubbleCount) {
        this.bubbles.push(this.createBubble(false));
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.life -= dtSec * 2.2;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    return this.getSnapshot();
  }

  popAt(x: number, y: number, touchSlop = 12): UrgeBubble | null {
    if (this.elapsedSec >= this.durationSec) {
      return null;
    }

    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      const b = this.bubbles[i];
      const dx = x - b.x;
      const dy = y - b.y;
      const hitRadius = b.radius + touchSlop;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        this.bubbles.splice(i, 1);
        this.poppedCount += 1;
        this.combo += 1;
        if (this.combo > this.bestCombo) {
          this.bestCombo = this.combo;
        }
        this.timeSinceLastPopSec = 0;
        const multiplier = Math.min(5, this.combo);
        this.score += 10 * multiplier;

        this.spawnSplatter(b);
        this.bubbles.push(this.createBubble(false));
        return b;
      }
    }
    return null;
  }

  getSnapshot(): BubblePopSnapshot {
    return {
      elapsedSec: this.elapsedSec,
      durationSec: this.durationSec,
      remainingSec: Math.max(0, Math.ceil(this.durationSec - this.elapsedSec)),
      bubbles: this.bubbles.map((b) => ({ ...b })),
      particles: this.particles.map((p) => ({ ...p })),
      poppedCount: this.poppedCount,
      combo: this.combo,
      bestCombo: this.bestCombo,
      score: this.score,
      isCompleted: this.elapsedSec >= this.durationSec,
    };
  }

  private populateInitialBubbles(): void {
    for (let i = 0; i < this.targetBubbleCount; i += 1) {
      this.bubbles.push(this.createBubble(true));
    }
  }

  private createBubble(scatterY: boolean): UrgeBubble {
    const radius = 18 + this.rng() * 18;
    const x =
      radius + 8 + this.rng() * Math.max(20, this.width - (radius + 8) * 2);
    const y = scatterY
      ? radius + this.rng() * Math.max(40, this.height - radius)
      : this.height + radius + this.rng() * 60;
    return {
      id: this.nextId++,
      x,
      y,
      radius,
      vy: 42 + this.rng() * 48,
      wobblePhase: this.rng() * Math.PI * 2,
      wobbleSpeed: 1.5 + this.rng() * 2.0,
      colorHex: BUBBLE_COLORS[Math.floor(this.rng() * BUBBLE_COLORS.length)],
    };
  }

  private respawnBubbleAtBottom(bubble: UrgeBubble): void {
    bubble.y = this.height + bubble.radius + 10 + this.rng() * 40;
    bubble.x =
      bubble.radius +
      8 +
      this.rng() * Math.max(20, this.width - (bubble.radius + 8) * 2);
  }

  private spawnSplatter(bubble: UrgeBubble): void {
    const count = 6;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + this.rng() * 0.4;
      const speed = 70 + this.rng() * 90;
      this.particles.push({
        id: this.nextId++,
        x: bubble.x,
        y: bubble.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3 + this.rng() * 4,
        colorHex: bubble.colorHex,
        life: 1,
      });
    }
  }
}

// ============================================================================
// 3. Ink Flow Doodle Engine (60s Calming Brush-Stroke Smoother & Color Cycler)
// ============================================================================

export interface DoodlePoint {
  x: number;
  y: number;
}

export interface InkStroke {
  id: number;
  colorHex: string;
  strokeWidth: number;
  points: DoodlePoint[];
  svgPath: string;
  ageSec: number;
  opacity: number;
}

export interface InkDoodleSnapshot {
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  strokes: InkStroke[];
  activeColorHex: string;
  activeStrokeWidth: number;
  totalVertices: number;
  strokesDrawn: number;
  isCompleted: boolean;
}

export const INK_DOODLE_PALETTE = [
  DAYLIGHT_TOKENS.pigment.emerald,
  DAYLIGHT_TOKENS.pigment.indigo,
  DAYLIGHT_TOKENS.pigment.gold,
  DAYLIGHT_TOKENS.pigment.terracotta,
  DAYLIGHT_TOKENS.pigment.lavender,
  DAYLIGHT_TOKENS.pigment.sage,
] as const;

export const MAX_INK_VERTICES = 2000;
export const STROKE_FADE_LIFETIME_SEC = 15;

/**
 * Converts raw pointer coordinates into a smooth quadratic-Bezier SVG path string.
 */
export function buildSmoothedSvgPath(points: readonly DoodlePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    path += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  path += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return path;
}

export class InkDoodleEngine {
  private readonly durationSec: number;
  private readonly maxVertices: number;
  private readonly autoFadeStrokes: boolean;

  private strokes: InkStroke[] = [];
  private activeStrokeId: number | null = null;
  private nextId = 1;
  private colorIndex = 0;
  private activeStrokeWidth = 8;
  private autoCycleColor = true;
  private elapsedSec = 0;
  private strokesDrawn = 0;

  constructor(options?: {
    durationSec?: number;
    maxVertices?: number;
    autoFadeStrokes?: boolean;
  }) {
    this.durationSec = options?.durationSec ?? DEFAULT_GAME_DURATION_SEC;
    this.maxVertices = options?.maxVertices ?? MAX_INK_VERTICES;
    this.autoFadeStrokes = options?.autoFadeStrokes ?? true;
  }

  reset(): void {
    this.strokes = [];
    this.activeStrokeId = null;
    this.colorIndex = 0;
    this.elapsedSec = 0;
    this.strokesDrawn = 0;
  }

  setAutoCycleColor(enabled: boolean): void {
    this.autoCycleColor = enabled;
  }

  setStrokeWidth(width: number): void {
    this.activeStrokeWidth = Math.max(2, Math.min(24, width));
  }

  selectColor(colorHex: string): void {
    const idx = INK_DOODLE_PALETTE.indexOf(
      colorHex as (typeof INK_DOODLE_PALETTE)[number]
    );
    if (idx >= 0) {
      this.colorIndex = idx;
    }
  }

  cycleColor(): string {
    this.colorIndex = (this.colorIndex + 1) % INK_DOODLE_PALETTE.length;
    return INK_DOODLE_PALETTE[this.colorIndex];
  }

  getActiveColor(): string {
    return INK_DOODLE_PALETTE[this.colorIndex];
  }

  beginStroke(x: number, y: number): InkStroke {
    const id = this.nextId++;
    const stroke: InkStroke = {
      id,
      colorHex: this.getActiveColor(),
      strokeWidth: this.activeStrokeWidth,
      points: [{ x, y }],
      svgPath: buildSmoothedSvgPath([{ x, y }]),
      ageSec: 0,
      opacity: 1,
    };
    this.strokes.push(stroke);
    this.activeStrokeId = id;
    this.strokesDrawn += 1;
    this.pruneVertexBudget();
    return stroke;
  }

  addPoint(x: number, y: number, minDistancePx = 2.5): boolean {
    if (this.activeStrokeId === null) return false;
    const stroke = this.strokes.find((s) => s.id === this.activeStrokeId);
    if (!stroke) return false;

    const last = stroke.points[stroke.points.length - 1];
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy < minDistancePx * minDistancePx) {
        return false;
      }
    }

    stroke.points.push({ x, y });
    stroke.svgPath = buildSmoothedSvgPath(stroke.points);
    this.pruneVertexBudget();
    return true;
  }

  endStroke(): void {
    if (this.activeStrokeId === null) return;
    this.activeStrokeId = null;
    if (this.autoCycleColor) {
      this.cycleColor();
    }
  }

  undoLastStroke(): void {
    this.activeStrokeId = null;
    this.strokes.pop();
  }

  clear(): void {
    this.activeStrokeId = null;
    this.strokes = [];
  }

  step(dtSec: number): InkDoodleSnapshot {
    if (dtSec > 0 && this.elapsedSec < this.durationSec) {
      this.elapsedSec = Math.min(this.durationSec, this.elapsedSec + dtSec);
    }

    if (this.autoFadeStrokes && dtSec > 0) {
      for (let i = this.strokes.length - 1; i >= 0; i -= 1) {
        const s = this.strokes[i];
        if (s.id === this.activeStrokeId) continue;
        s.ageSec += dtSec;
        s.opacity = clamp01(1 - s.ageSec / STROKE_FADE_LIFETIME_SEC);
        if (s.ageSec >= STROKE_FADE_LIFETIME_SEC) {
          this.strokes.splice(i, 1);
        }
      }
    }

    return this.getSnapshot();
  }

  getTotalVertices(): number {
    let total = 0;
    for (const s of this.strokes) {
      total += s.points.length;
    }
    return total;
  }

  getSnapshot(): InkDoodleSnapshot {
    return {
      elapsedSec: this.elapsedSec,
      durationSec: this.durationSec,
      remainingSec: Math.max(0, Math.ceil(this.durationSec - this.elapsedSec)),
      strokes: this.strokes.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p })),
      })),
      activeColorHex: this.getActiveColor(),
      activeStrokeWidth: this.activeStrokeWidth,
      totalVertices: this.getTotalVertices(),
      strokesDrawn: this.strokesDrawn,
      isCompleted: this.elapsedSec >= this.durationSec,
    };
  }

  private pruneVertexBudget(): void {
    while (this.getTotalVertices() > this.maxVertices && this.strokes.length > 1) {
      const oldest = this.strokes[0];
      if (oldest.id === this.activeStrokeId) break;
      this.strokes.shift();
    }
    // If a single gigantic stroke exceeds maxVertices, drop oldest points from its head
    if (this.strokes.length === 1 && this.getTotalVertices() > this.maxVertices) {
      const only = this.strokes[0];
      const excess = only.points.length - this.maxVertices;
      if (excess > 0) {
        only.points.splice(0, excess);
        only.svgPath = buildSmoothedSvgPath(only.points);
      }
    }
  }
}

// ============================================================================
// 4. Focus Dot Dash Engine (Rapid Visuospatial Target Catcher)
// ============================================================================

export interface DotTarget {
  id: number;
  x: number;
  y: number;
  radius: number;
  colorHex: string;
  ttlSec: number;
  remainingSec: number;
}

export interface ConstellationNode {
  x: number;
  y: number;
  colorHex: string;
}

export interface DotDashSnapshot {
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  activeTarget: DotTarget | null;
  constellation: ConstellationNode[];
  hits: number;
  misses: number;
  combo: number;
  bestCombo: number;
  score: number;
  accuracyPct: number;
  currentWindowSec: number;
  isCompleted: boolean;
}

const DOT_INITIAL_WINDOW_SEC = 1.8;
const DOT_MIN_WINDOW_SEC = 0.7;

export class DotDashEngine {
  private width: number;
  private height: number;
  private readonly durationSec: number;
  private readonly rng: () => number;

  private activeTarget: DotTarget | null = null;
  private constellation: ConstellationNode[] = [];
  private nextId = 1;
  private elapsedSec = 0;
  private hits = 0;
  private misses = 0;
  private combo = 0;
  private bestCombo = 0;
  private score = 0;

  constructor(options?: {
    width?: number;
    height?: number;
    durationSec?: number;
    seed?: number;
  }) {
    this.width = options?.width ?? 360;
    this.height = options?.height ?? 480;
    this.durationSec = options?.durationSec ?? DEFAULT_GAME_DURATION_SEC;
    this.rng = createSeededRng(options?.seed ?? 77);
    this.spawnTarget();
  }

  setBounds(width: number, height: number): void {
    if (width > 80 && height > 80) {
      this.width = width;
      this.height = height;
    }
  }

  reset(): void {
    this.activeTarget = null;
    this.constellation = [];
    this.elapsedSec = 0;
    this.hits = 0;
    this.misses = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.score = 0;
    this.spawnTarget();
  }

  getCurrentWindowSec(): number {
    const progress = clamp01(this.elapsedSec / Math.max(1, this.durationSec));
    const speedFactor = Math.min(1, progress * 0.7 + this.hits * 0.015);
    return (
      DOT_INITIAL_WINDOW_SEC -
      (DOT_INITIAL_WINDOW_SEC - DOT_MIN_WINDOW_SEC) * speedFactor
    );
  }

  step(dtSec: number): DotDashSnapshot {
    if (dtSec <= 0) return this.getSnapshot();

    if (this.elapsedSec < this.durationSec) {
      this.elapsedSec = Math.min(this.durationSec, this.elapsedSec + dtSec);
    }

    if (this.elapsedSec >= this.durationSec) {
      this.activeTarget = null;
      return this.getSnapshot();
    }

    if (this.activeTarget) {
      this.activeTarget.remainingSec -= dtSec;
      if (this.activeTarget.remainingSec <= 0) {
        this.misses += 1;
        this.combo = 0;
        this.spawnTarget();
      }
    } else {
      this.spawnTarget();
    }

    return this.getSnapshot();
  }

  tapAt(x: number, y: number, touchSlop = 14): { hit: boolean; target: DotTarget | null } {
    if (this.elapsedSec >= this.durationSec || !this.activeTarget) {
      return { hit: false, target: null };
    }

    const target = this.activeTarget;
    const dx = x - target.x;
    const dy = y - target.y;
    const hitRadius = target.radius + touchSlop;

    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      this.hits += 1;
      this.combo += 1;
      if (this.combo > this.bestCombo) {
        this.bestCombo = this.combo;
      }
      this.score += 15 + Math.min(10, this.combo) * 5;
      this.constellation.push({
        x: target.x,
        y: target.y,
        colorHex: target.colorHex,
      });
      if (this.constellation.length > 40) {
        this.constellation.shift();
      }
      this.spawnTarget();
      return { hit: true, target };
    }

    this.misses += 1;
    this.combo = 0;
    return { hit: false, target: null };
  }

  getSnapshot(): DotDashSnapshot {
    const totalAttempts = this.hits + this.misses;
    const accuracyPct =
      totalAttempts === 0 ? 100 : Math.round((this.hits / totalAttempts) * 100);

    return {
      elapsedSec: this.elapsedSec,
      durationSec: this.durationSec,
      remainingSec: Math.max(0, Math.ceil(this.durationSec - this.elapsedSec)),
      activeTarget: this.activeTarget ? { ...this.activeTarget } : null,
      constellation: this.constellation.map((node) => ({ ...node })),
      hits: this.hits,
      misses: this.misses,
      combo: this.combo,
      bestCombo: this.bestCombo,
      score: this.score,
      accuracyPct,
      currentWindowSec: this.getCurrentWindowSec(),
      isCompleted: this.elapsedSec >= this.durationSec,
    };
  }

  private spawnTarget(): void {
    const radius = 24;
    const margin = radius + 16;
    const x =
      margin + this.rng() * Math.max(20, this.width - margin * 2);
    const y =
      margin + this.rng() * Math.max(20, this.height - margin * 2);
    const ttlSec = this.getCurrentWindowSec();
    const colorHex =
      INK_DOODLE_PALETTE[Math.floor(this.rng() * INK_DOODLE_PALETTE.length)];

    this.activeTarget = {
      id: this.nextId++,
      x,
      y,
      radius,
      colorHex,
      ttlSec,
      remainingSec: ttlSec,
    };
  }
}
