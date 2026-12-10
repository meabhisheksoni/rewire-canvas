import { PIGMENT_REWARDS } from '../core/resilience.ts';
import type {
  Affirmation,
  CompanionMood,
  CompanionState,
  TriggerTag,
} from '../core/types.ts';

export const ABSENCE_WELCOME_THRESHOLD_MS = 72 * 60 * 60 * 1000;
const MS_PER_DAY = 86_400_000;

export type StudioItemCategory = 'brush' | 'paper' | 'accessory';

export interface StudioCosmeticItem {
  id: string;
  title: string;
  category: StudioItemCategory;
  cost: number;
  description: string;
  accentHex: string;
}

export interface StudioCatalogEntry extends StudioCosmeticItem {
  isUnlocked: boolean;
  canAfford: boolean;
  dropsNeeded: number;
}

export interface StudioLoadout {
  brushId: string;
  paperId: string;
  accessoryId: string | null;
}

export type CompanionEvent =
  | { type: 'DAY_TICK_STAMPED'; now?: number }
  | { type: 'DAY_CROSS_STAMPED'; hasReflection?: boolean; now?: number }
  | { type: 'SOS_OPENED'; now?: number }
  | { type: 'SOS_SURFED_WIN'; now?: number }
  | { type: 'AFFIRMATION_CREATED'; now?: number }
  | { type: 'SLEEP_TIMER_ACTIVE'; now?: number }
  | { type: 'SLEEP_TIMER_STOPPED'; now?: number }
  | { type: 'USER_TAPPED_PIP'; now?: number }
  | { type: 'IDLE_SETTLED'; now?: number }
  | { type: 'RETURNED_TO_CANVAS'; now?: number };

export interface AbsenceWelcomeResult {
  isReturningAfterAbsence: boolean;
  daysAway: number;
  greeting: string | null;
  xpDelta: 0;
  penaltyApplied: false;
}

export interface CompanionTransitionResult {
  state: CompanionState;
  xpAwarded: number;
  welcome: AbsenceWelcomeResult;
}

export interface UnlockStudioItemResult {
  state: CompanionState;
  unlocked: boolean;
  alreadyOwned: boolean;
  reason?: 'unknown_item' | 'insufficient_drops';
  needed: number;
  item: StudioCosmeticItem | null;
}

export interface PipDialogue {
  speaker: string;
  text: string;
  moodState: CompanionMood;
  source: 'companion' | 'user_affirmation' | 'welcome_back';
  affirmationId?: string;
}

export const STUDIO_COSMETIC_CATALOG: readonly StudioCosmeticItem[] = [
  {
    id: 'brush_sage',
    title: 'Sage Studio Brush',
    category: 'brush',
    cost: 0,
    description: 'Pip’s trusty everyday soft-bristle watercolor tail.',
    accentHex: '#84A98C',
  },
  {
    id: 'brush_gold_leaf',
    title: 'Gold-Leaf Tip',
    category: 'brush',
    cost: 30,
    description: 'Adds warm shimmering flecks to Pip’s brush bristles.',
    accentHex: '#E8A838',
  },
  {
    id: 'brush_starlight',
    title: 'Starlight Gouache',
    category: 'brush',
    cost: 60,
    description: 'Luminous twilight-indigo bristles for calm evening painting.',
    accentHex: '#9B8EC4',
  },
  {
    id: 'paper_cotton',
    title: 'Warm Pressed Cotton',
    category: 'paper',
    cost: 0,
    description: 'Classic cold-press sketchbook paper.',
    accentHex: '#F9F4EA',
  },
  {
    id: 'paper_monsoon',
    title: 'Monsoon Mist Paper',
    category: 'paper',
    cost: 25,
    description: 'Soft misty sage grain inspired by quiet rain.',
    accentHex: '#84A98C',
  },
  {
    id: 'paper_sakura',
    title: 'Blossom Wash Sheet',
    category: 'paper',
    cost: 40,
    description: 'Delicate warm-rose parchment borders.',
    accentHex: '#D16B54',
  },
  {
    id: 'paper_midnight',
    title: 'Midnight Indigo Folio',
    category: 'paper',
    cost: 55,
    description: 'Deep cozy studio paper for late-night reflection.',
    accentHex: '#3D5275',
  },
  {
    id: 'acc_beret',
    title: 'Painter’s Beret',
    category: 'accessory',
    cost: 20,
    description: 'A snug plum-terracotta beret tilted over one fox ear.',
    accentHex: '#D16B54',
  },
  {
    id: 'acc_glasses',
    title: 'Vintage Round Glasses',
    category: 'accessory',
    cost: 35,
    description: 'Warm brass wire-frames for focused studio sessions.',
    accentHex: '#E8A838',
  },
  {
    id: 'acc_scarf',
    title: 'Cozy Sage Scarf',
    category: 'accessory',
    cost: 50,
    description: 'Hand-knit studio scarf for rainy nights.',
    accentHex: '#2E8B6E',
  },
] as const;

const MOOD_COPY: Record<CompanionMood, readonly string[]> = {
  calm: [
    'Quiet brush, steady mind. Ready whenever you are.',
    'One honest stroke at a time—no rush today.',
    'Our sketchbook stays open and patient beside you.',
  ],
  cheering: [
    'Another brushstroke on your canvas! Future-you is smiling.',
    'Look at that fresh pigment—you showed up for yourself today.',
    'Steady steps paint big worlds. Proud of your calm!',
  ],
  comforting: [
    'Tough wave today? No judgment—let’s map what sparked it.',
    'Warm tea is poured. One cross never erases your painted canvas.',
    'Thank you for being honest with yourself. That awareness is real rewiring.',
  ],
  shielding: [
    'I’ve got the umbrella up. Stay with me for 60 seconds.',
    'Breathe with me—this wave crests and passes while we hold steady.',
    'Read what calm-you wrote. We do not have to act on this urge.',
  ],
  sleeping: [
    'Curled up cozy under the quilt. Rest easy tonight.',
    'Soft rain, quiet studio, zero screens needed.',
  ],
};

export function createInitialCompanionState(
  now = Date.now(),
  petName = 'Pip'
): CompanionState {
  return {
    id: 'primary',
    petName,
    species: 'fox_brush',
    xp: 0,
    moodState: 'calm',
    unlockedBrushes: ['brush_sage', 'paper_cotton'],
    canvasSeed: 42,
    revision: 1,
    updatedAt: now,
  };
}

/**
 * Evaluates absence duration without ANY punitive decay or XP penalty.
 */
export function evaluateAbsenceWelcome(
  lastActiveAt: number,
  now = Date.now()
): AbsenceWelcomeResult {
  const elapsed = Math.max(0, now - lastActiveAt);
  if (elapsed < ABSENCE_WELCOME_THRESHOLD_MS) {
    return {
      isReturningAfterAbsence: false,
      daysAway: 0,
      greeting: null,
      xpDelta: 0,
      penaltyApplied: false,
    };
  }

  const daysAway = Math.max(3, Math.floor(elapsed / MS_PER_DAY));
  const greeting =
    daysAway >= 14
      ? `I kept your paints fresh while you were away for ${daysAway} days. Welcome back to the easel.`
      : 'I kept your paints fresh while you were away.';

  return {
    isReturningAfterAbsence: true,
    daysAway,
    greeting,
    xpDelta: 0,
    penaltyApplied: false,
  };
}

/**
 * Pure deterministic reducer transitioning Pip's 5-state machine and Pigment Drops.
 * Never subtracts Pigment Drops on cross stamps, taps, or prolonged absence.
 */
export function applyCompanionEvent(
  state: CompanionState,
  event: CompanionEvent
): CompanionTransitionResult {
  const now = event.now ?? Date.now();
  const welcome = evaluateAbsenceWelcome(state.updatedAt, now);

  let nextMood: CompanionMood = state.moodState;
  let xpAwarded = 0;

  switch (event.type) {
    case 'DAY_TICK_STAMPED':
      nextMood = 'cheering';
      xpAwarded = PIGMENT_REWARDS.TICK;
      break;
    case 'DAY_CROSS_STAMPED':
      nextMood = 'comforting';
      xpAwarded = event.hasReflection
        ? PIGMENT_REWARDS.CROSS_TRIGGER_REFLECTION
        : 0;
      break;
    case 'SOS_OPENED':
      nextMood = 'shielding';
      break;
    case 'SOS_SURFED_WIN':
      nextMood = 'cheering';
      xpAwarded = PIGMENT_REWARDS.URGE_SESSION_SURFED;
      break;
    case 'AFFIRMATION_CREATED':
      nextMood = 'cheering';
      xpAwarded = PIGMENT_REWARDS.AFFIRMATION_SAVED;
      break;
    case 'SLEEP_TIMER_ACTIVE':
      nextMood = 'sleeping';
      break;
    case 'SLEEP_TIMER_STOPPED':
    case 'IDLE_SETTLED':
    case 'RETURNED_TO_CANVAS':
      nextMood = 'calm';
      break;
    case 'USER_TAPPED_PIP':
      nextMood =
        state.moodState === 'sleeping' || state.moodState === 'shielding'
          ? state.moodState
          : 'calm';
      break;
  }

  const nextState: CompanionState = {
    ...state,
    xp: Math.max(0, state.xp + xpAwarded),
    moodState: nextMood,
    revision: state.revision + 1,
    updatedAt: Math.max(state.updatedAt, now),
  };

  return {
    state: nextState,
    xpAwarded,
    welcome,
  };
}

export function getStudioItemById(itemId: string): StudioCosmeticItem | null {
  return STUDIO_COSMETIC_CATALOG.find((item) => item.id === itemId) ?? null;
}

export function getAvailableStudioCatalog(
  state: CompanionState
): StudioCatalogEntry[] {
  const owned = new Set(state.unlockedBrushes);
  return STUDIO_COSMETIC_CATALOG.map((item) => {
    const isUnlocked = owned.has(item.id) || item.cost === 0;
    return {
      ...item,
      isUnlocked,
      canAfford: isUnlocked || state.xp >= item.cost,
      dropsNeeded: isUnlocked ? 0 : Math.max(0, item.cost - state.xp),
    };
  });
}

export function unlockStudioItem(
  state: CompanionState,
  itemId: string,
  now = Date.now()
): UnlockStudioItemResult {
  const item = getStudioItemById(itemId);
  if (!item) {
    return {
      state,
      unlocked: false,
      alreadyOwned: false,
      reason: 'unknown_item',
      needed: 0,
      item: null,
    };
  }

  if (state.unlockedBrushes.includes(item.id)) {
    return {
      state,
      unlocked: false,
      alreadyOwned: true,
      needed: 0,
      item,
    };
  }

  if (state.xp < item.cost) {
    return {
      state,
      unlocked: false,
      alreadyOwned: false,
      reason: 'insufficient_drops',
      needed: item.cost - state.xp,
      item,
    };
  }

  const nextState: CompanionState = {
    ...state,
    xp: state.xp - item.cost,
    unlockedBrushes: [...state.unlockedBrushes, item.id],
    revision: state.revision + 1,
    updatedAt: Math.max(state.updatedAt, now),
  };

  return {
    state: nextState,
    unlocked: true,
    alreadyOwned: false,
    needed: 0,
    item,
  };
}

export function resolveStudioLoadout(
  state: CompanionState,
  preferred?: Partial<StudioLoadout>
): StudioLoadout {
  const owned = new Set(state.unlockedBrushes);
  const pick = (
    preferredId: string | null | undefined,
    category: StudioItemCategory,
    fallback: string | null
  ): string | null => {
    if (preferredId && owned.has(preferredId)) {
      const item = getStudioItemById(preferredId);
      if (item && item.category === category) return item.id;
    }
    return fallback;
  };

  return {
    brushId: pick(preferred?.brushId, 'brush', 'brush_sage') ?? 'brush_sage',
    paperId: pick(preferred?.paperId, 'paper', 'paper_cotton') ?? 'paper_cotton',
    accessoryId: pick(preferred?.accessoryId, 'accessory', null),
  };
}

export function buildPipDialogue(input: {
  moodState: CompanionMood;
  petName?: string;
  affirmations?: readonly Affirmation[];
  welcome?: AbsenceWelcomeResult | null;
  triggerTag?: TriggerTag | null;
  seedIndex?: number;
}): PipDialogue {
  const speaker = input.petName?.trim() || 'Pip';

  if (input.welcome?.isReturningAfterAbsence && input.welcome.greeting) {
    return {
      speaker,
      text: input.welcome.greeting,
      moodState: input.moodState,
      source: 'welcome_back',
    };
  }

  const activeAffirmations = (input.affirmations ?? []).filter(
    (a) => a.deletedAt === null && a.textContent.trim().length > 0
  );

  if (input.moodState === 'shielding' && activeAffirmations.length > 0) {
    const pinned = activeAffirmations.filter((a) => a.isPinnedForSos);
    const pool = pinned.length > 0 ? pinned : activeAffirmations;
    const chosen = pool[Math.abs(input.seedIndex ?? 0) % pool.length];
    if (chosen) {
      return {
        speaker,
        text: `Your own reminder: "${chosen.textContent.trim()}"`,
        moodState: input.moodState,
        source: 'user_affirmation',
        affirmationId: chosen.id,
      };
    }
  }

  if (input.moodState === 'comforting' && input.triggerTag) {
    const label = input.triggerTag.replace('_', ' ');
    return {
      speaker,
      text: `Noted "${label}" gently on the margin. Every mapped trigger makes tomorrow clearer.`,
      moodState: input.moodState,
      source: 'companion',
    };
  }

  const lines = MOOD_COPY[input.moodState];
  const text = lines[Math.abs(input.seedIndex ?? 0) % lines.length] ?? lines[0];

  return {
    speaker,
    text,
    moodState: input.moodState,
    source: 'companion',
  };
}
