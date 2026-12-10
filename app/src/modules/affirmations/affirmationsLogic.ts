import { DAYLIGHT_TOKENS } from '../../theme/tokens.ts';
import type { Affirmation, HabitCategory, TriggerTag } from '../core/types.ts';

export const DOODLE_CANVAS_WIDTH = 300;
export const DOODLE_CANVAS_HEIGHT = 200;
export const DOODLE_MIN_STROKE_WIDTH = 1;
export const DOODLE_MAX_STROKE_WIDTH = 24;
export const DOODLE_DEFAULT_STROKE_WIDTH = 4;
export const DOODLE_BRUSH_WIDTHS = [3, 6, 12] as const;

export const MAX_SOS_PINNED_AFFIRMATIONS = 5;
export const MIN_VOICE_MEMO_DURATION_MS = 1_000;
export const MAX_VOICE_MEMO_DURATION_MS = 60_000;

export const DOODLE_PALETTE_SWATCHES: readonly {
  id: string;
  label: string;
  hex: string;
}[] = [
  { id: 'charcoal', label: 'Ink', hex: DAYLIGHT_TOKENS.ink.charcoal },
  { id: 'emerald', label: 'Emerald', hex: DAYLIGHT_TOKENS.pigment.emerald },
  { id: 'indigo', label: 'Indigo', hex: DAYLIGHT_TOKENS.pigment.indigo },
  { id: 'gold', label: 'Gold', hex: DAYLIGHT_TOKENS.pigment.gold },
  {
    id: 'terracotta',
    label: 'Terracotta',
    hex: DAYLIGHT_TOKENS.pigment.terracotta,
  },
  { id: 'lavender', label: 'Lavender', hex: DAYLIGHT_TOKENS.pigment.lavender },
] as const;

export const TRIGGER_TAG_LABELS: Record<TriggerTag, string> = {
  boredom: 'Boredom',
  stress: 'Stress',
  late_night: 'Late Night',
  social: 'Social',
  fatigue: 'Fatigue',
  loneliness: 'Loneliness',
  other: 'Other',
};

export interface DoodlePoint {
  x: number;
  y: number;
}

export interface DoodleBounds {
  width: number;
  height: number;
}

export interface DoodleStroke {
  colorHex: string;
  strokeWidth: number;
  pointsSvgPath: string;
}

export interface PersonalAffirmation extends Affirmation {
  triggerTag?: TriggerTag | null;
  doodleStrokes?: DoodleStroke[];
  doodleStrokesJson?: string | null;
  audioSha256?: string | null;
}

export type AffirmationFilterMode = 'all' | 'pinned_sos' | 'voice' | 'doodle';

export interface StarterAffirmationPrompt {
  id: string;
  category: HabitCategory;
  title: string;
  textContent: string;
  triggerTag: TriggerTag;
}

export interface VoiceDurationValidation {
  valid: boolean;
  clampedMs: number;
  reason: 'ok' | 'too_short' | 'too_long' | 'invalid';
}

export interface CreateAffirmationInput {
  id: string;
  habitId?: string | null;
  textContent: string;
  doodleStrokes?: readonly DoodleStroke[];
  audioFileName?: string | null;
  audioDurationMs?: number;
  audioSha256?: string | null;
  triggerTag?: TriggerTag | null;
  isPinnedForSos?: boolean;
}

export const STARTER_AFFIRMATION_PROMPTS: readonly StarterAffirmationPrompt[] = [
  {
    id: 'starter_porn_clear_mornings',
    category: 'porn',
    title: 'Clear Mornings',
    textContent:
      'Five minutes of fog steals tomorrow morning’s energy. Step away from the screen, splash cold water, and keep your clarity.',
    triggerTag: 'late_night',
  },
  {
    id: 'starter_porn_loneliness',
    category: 'porn',
    title: 'Real Connection',
    textContent:
      'This urge is asking for comfort, not pixels. Put the phone down, breathe for 60 seconds, and protect the person you are becoming.',
    triggerTag: 'loneliness',
  },
  {
    id: 'starter_procrastination_5min',
    category: 'procrastination',
    title: 'Five-Minute Start',
    textContent:
      'I do not need to finish the whole mountain right now. Open the file, do five messy minutes, and let momentum carry the rest.',
    triggerTag: 'stress',
  },
  {
    id: 'starter_procrastination_boredom',
    category: 'procrastination',
    title: 'Surf the Friction',
    textContent:
      'Avoidance feels safe for ten seconds and heavy for ten hours. Start small before checking anything else.',
    triggerTag: 'boredom',
  },
  {
    id: 'starter_smoking_wave',
    category: 'smoking',
    title: '90-Second Craving Wave',
    textContent:
      'A physical craving peaks and falls in under three minutes. Breathe deep, drink water, and enjoy lungs that feel lighter each day.',
    triggerTag: 'stress',
  },
  {
    id: 'starter_smoking_social',
    category: 'smoking',
    title: 'Hands Free',
    textContent:
      'I can take a break and step outside for fresh air without lighting up. My calm does not depend on smoke.',
    triggerTag: 'social',
  },
  {
    id: 'starter_custom_anchor',
    category: 'custom',
    title: 'Future-Me Note',
    textContent:
      'Notice the urge, name it without shame, and give yourself 60 seconds to choose the version of today you will feel proud of tonight.',
    triggerTag: 'other',
  },
] as const;

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;

function roundCoord(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeBounds(bounds?: Partial<DoodleBounds>): DoodleBounds {
  const width =
    bounds?.width && Number.isFinite(bounds.width) && bounds.width > 0
      ? bounds.width
      : DOODLE_CANVAS_WIDTH;
  const height =
    bounds?.height && Number.isFinite(bounds.height) && bounds.height > 0
      ? bounds.height
      : DOODLE_CANVAS_HEIGHT;
  return { width, height };
}

export function getStarterPromptsForCategory(
  category?: HabitCategory
): StarterAffirmationPrompt[] {
  if (!category) {
    return [...STARTER_AFFIRMATION_PROMPTS];
  }
  const matching = STARTER_AFFIRMATION_PROMPTS.filter(
    (prompt) => prompt.category === category
  );
  return matching.length > 0
    ? matching
    : STARTER_AFFIRMATION_PROMPTS.filter((p) => p.category === 'custom');
}

export function validateVoiceMemoDuration(
  durationMs: number
): VoiceDurationValidation {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return { valid: false, clampedMs: 0, reason: 'invalid' };
  }
  const rounded = Math.round(durationMs);
  if (rounded < MIN_VOICE_MEMO_DURATION_MS) {
    return { valid: false, clampedMs: rounded, reason: 'too_short' };
  }
  if (rounded > MAX_VOICE_MEMO_DURATION_MS) {
    return {
      valid: false,
      clampedMs: MAX_VOICE_MEMO_DURATION_MS,
      reason: 'too_long',
    };
  }
  return { valid: true, clampedMs: rounded, reason: 'ok' };
}

export function sanitizeDoodlePoints(
  points: readonly DoodlePoint[],
  bounds?: Partial<DoodleBounds>
): DoodlePoint[] {
  const { width, height } = normalizeBounds(bounds);
  const cleaned: DoodlePoint[] = [];

  for (const pt of points) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      continue;
    }
    const nextPt: DoodlePoint = {
      x: roundCoord(clamp(pt.x, 0, width)),
      y: roundCoord(clamp(pt.y, 0, height)),
    };
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.x === nextPt.x && prev.y === nextPt.y) {
      continue;
    }
    cleaned.push(nextPt);
  }

  return cleaned;
}

export function buildDoodleSvgPath(
  points: readonly DoodlePoint[],
  bounds?: Partial<DoodleBounds>
): string {
  const { width } = normalizeBounds(bounds);
  const safe = sanitizeDoodlePoints(points, bounds);
  if (safe.length === 0) {
    return '';
  }
  if (safe.length === 1) {
    const p = safe[0];
    const dotX =
      p.x + 0.1 <= width ? roundCoord(p.x + 0.1) : roundCoord(p.x - 0.1);
    return `M ${p.x} ${p.y} L ${dotX} ${p.y}`;
  }
  const [first, ...rest] = safe;
  const segments = [`M ${first.x} ${first.y}`];
  for (const pt of rest) {
    segments.push(`L ${pt.x} ${pt.y}`);
  }
  return segments.join(' ');
}

const SVG_CMD_TOKEN_RE = /([MLQCmlqc])|(-?\d*\.?\d+(?:e[+-]?\d+)?)/g;

/**
 * Parses an SVG path string containing M/L/Q/C commands, clamps every coordinate
 * into [0, width] x [0, height], and drops invalid/NaN tokens.
 */
export function sanitizeSvgPathCoordinates(
  svgPath: string,
  bounds?: Partial<DoodleBounds>
): string {
  if (typeof svgPath !== 'string' || svgPath.trim().length === 0) {
    return '';
  }
  const { width, height } = normalizeBounds(bounds);
  const tokens = svgPath.match(SVG_CMD_TOKEN_RE);
  if (!tokens || tokens.length === 0) {
    return '';
  }

  const out: string[] = [];
  let index = 0;
  let activeCommand = '';
  let hasMove = false;
  let hasGeometry = false;

  const readPair = (): DoodlePoint | null => {
    const rawX = tokens[index];
    const rawY = tokens[index + 1];
    if (rawX === undefined || rawY === undefined) return null;
    const x = Number(rawX);
    const y = Number(rawY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    index += 2;
    return {
      x: roundCoord(clamp(x, 0, width)),
      y: roundCoord(clamp(y, 0, height)),
    };
  };

  while (index < tokens.length) {
    const token = tokens[index];
    if (/^[MLQCmlqc]$/.test(token)) {
      activeCommand = token.toUpperCase();
      index += 1;
      continue;
    }

    if (!activeCommand) {
      index += 1;
      continue;
    }

    if (activeCommand === 'M' || activeCommand === 'L') {
      const pt = readPair();
      if (!pt) break;
      const cmd = activeCommand === 'M' && !hasMove ? 'M' : 'L';
      if (cmd === 'M') {
        hasMove = true;
      } else {
        hasGeometry = true;
      }
      out.push(`${cmd} ${pt.x} ${pt.y}`);
      if (activeCommand === 'M') {
        activeCommand = 'L';
      }
    } else if (activeCommand === 'Q') {
      const ctrl = readPair();
      const end = readPair();
      if (!ctrl || !end || !hasMove) break;
      hasGeometry = true;
      out.push(`Q ${ctrl.x} ${ctrl.y} ${end.x} ${end.y}`);
    } else if (activeCommand === 'C') {
      const c1 = readPair();
      const c2 = readPair();
      const end = readPair();
      if (!c1 || !c2 || !end || !hasMove) break;
      hasGeometry = true;
      out.push(`C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`);
    }
  }

  if (!hasMove) {
    return '';
  }

  if (!hasGeometry && out.length === 1) {
    const parts = out[0].split(' ');
    const x = Number(parts[1]);
    const y = Number(parts[2]);
    const dotX = x + 0.1 <= width ? roundCoord(x + 0.1) : roundCoord(x - 0.1);
    out.push(`L ${dotX} ${y}`);
  }

  return out.join(' ');
}

export function sanitizeDoodleStrokes(
  strokes: readonly DoodleStroke[],
  bounds?: Partial<DoodleBounds>
): DoodleStroke[] {
  const result: DoodleStroke[] = [];

  for (const stroke of strokes) {
    if (!stroke || typeof stroke.pointsSvgPath !== 'string') {
      continue;
    }
    const cleanPath = sanitizeSvgPathCoordinates(stroke.pointsSvgPath, bounds);
    if (!cleanPath) {
      continue;
    }
    const colorHex =
      typeof stroke.colorHex === 'string' && HEX_COLOR_RE.test(stroke.colorHex)
        ? stroke.colorHex
        : DAYLIGHT_TOKENS.ink.charcoal;
    const strokeWidth = Number.isFinite(stroke.strokeWidth)
      ? roundCoord(
          clamp(
            stroke.strokeWidth,
            DOODLE_MIN_STROKE_WIDTH,
            DOODLE_MAX_STROKE_WIDTH
          )
        )
      : DOODLE_DEFAULT_STROKE_WIDTH;

    result.push({
      colorHex,
      strokeWidth,
      pointsSvgPath: cleanPath,
    });
  }

  return result;
}

export function parseDoodleStrokesJson(
  json: string | null | undefined,
  bounds?: Partial<DoodleBounds>
): DoodleStroke[] {
  if (!json || typeof json !== 'string') {
    return [];
  }
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return sanitizeDoodleStrokes(parsed as DoodleStroke[], bounds);
  } catch {
    return [];
  }
}

export function serializeDoodleStrokes(
  strokes: readonly DoodleStroke[],
  bounds?: Partial<DoodleBounds>
): string | null {
  const clean = sanitizeDoodleStrokes(strokes, bounds);
  return clean.length > 0 ? JSON.stringify(clean) : null;
}

export function resolveDoodleStrokes(
  affirmation: Pick<PersonalAffirmation, 'doodleStrokes' | 'doodleStrokesJson'>
): DoodleStroke[] {
  if (affirmation.doodleStrokes && affirmation.doodleStrokes.length > 0) {
    return sanitizeDoodleStrokes(affirmation.doodleStrokes);
  }
  return parseDoodleStrokesJson(affirmation.doodleStrokesJson);
}

export function hasVoiceMemo(
  affirmation: Pick<PersonalAffirmation, 'audioFileName' | 'audioDurationMs'>
): boolean {
  return (
    typeof affirmation.audioFileName === 'string' &&
    affirmation.audioFileName.trim().length > 0 &&
    affirmation.audioDurationMs >= MIN_VOICE_MEMO_DURATION_MS
  );
}

export function hasDoodleArt(
  affirmation: Pick<PersonalAffirmation, 'doodleStrokes' | 'doodleStrokesJson'>
): boolean {
  return resolveDoodleStrokes(affirmation).length > 0;
}

/**
 * Sorts active (non-deleted) affirmations with SOS-pinned cards strictly first,
 * followed by most recently updated, highest playCount, and deterministic id order.
 */
export function sortAffirmationsForSos<T extends PersonalAffirmation>(
  affirmations: readonly T[]
): T[] {
  return affirmations
    .filter((item) => item.deletedAt === null)
    .slice()
    .sort((a, b) => {
      if (a.isPinnedForSos !== b.isPinnedForSos) {
        return a.isPinnedForSos ? -1 : 1;
      }
      if (a.updatedAt !== b.updatedAt) {
        return b.updatedAt - a.updatedAt;
      }
      if (a.playCount !== b.playCount) {
        return b.playCount - a.playCount;
      }
      return a.id.localeCompare(b.id);
    });
}

/**
 * Matches active affirmations associated with a specific TriggerTag, either via
 * explicit `triggerTag` field or `#tag` / trigger label mention in `textContent`.
 */
export function matchAffirmationsByTrigger<T extends PersonalAffirmation>(
  affirmations: readonly T[],
  triggerTag: TriggerTag,
  habitId?: string | null
): T[] {
  const tagLower = triggerTag.toLowerCase();
  const labelLower = TRIGGER_TAG_LABELS[triggerTag].toLowerCase();

  const matches = affirmations.filter((item) => {
    if (item.deletedAt !== null) return false;
    if (item.triggerTag === triggerTag) return true;
    const textLower = item.textContent.toLowerCase();
    return (
      textLower.includes(`#${tagLower}`) ||
      textLower.includes(`#${labelLower.replace(/\s+/g, '')}`) ||
      textLower.includes(`#${labelLower}`)
    );
  });

  return matches.sort((a, b) => {
    if (a.isPinnedForSos !== b.isPinnedForSos) {
      return a.isPinnedForSos ? -1 : 1;
    }
    if (habitId) {
      const aHabit = a.habitId === habitId ? 1 : 0;
      const bHabit = b.habitId === habitId ? 1 : 0;
      if (aHabit !== bHabit) return bHabit - aHabit;
    }
    const aExact = a.triggerTag === triggerTag ? 1 : 0;
    const bExact = b.triggerTag === triggerTag ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return b.updatedAt - a.updatedAt;
  });
}

export function filterAffirmations<T extends PersonalAffirmation>(
  affirmations: readonly T[],
  options: {
    query?: string;
    mode?: AffirmationFilterMode;
    habitId?: string | null;
    triggerTag?: TriggerTag | null;
    includeGlobal?: boolean;
  } = {}
): T[] {
  const mode = options.mode ?? 'all';
  const normalizedQuery = options.query?.trim().toLowerCase() ?? '';
  const includeGlobal = options.includeGlobal ?? true;

  const filtered = affirmations.filter((item) => {
    if (item.deletedAt !== null) return false;

    if (mode === 'pinned_sos' && !item.isPinnedForSos) return false;
    if (mode === 'voice' && !hasVoiceMemo(item)) return false;
    if (mode === 'doodle' && !hasDoodleArt(item)) return false;

    if (options.habitId) {
      const matchesHabit = item.habitId === options.habitId;
      const isGlobal = item.habitId === null;
      if (!matchesHabit && !(includeGlobal && isGlobal)) {
        return false;
      }
    }

    if (options.triggerTag && item.triggerTag !== options.triggerTag) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const cleanQuery = normalizedQuery.startsWith('#')
        ? normalizedQuery.slice(1)
        : normalizedQuery;
      const textMatch = item.textContent
        .toLowerCase()
        .includes(normalizedQuery);
      const tagMatch =
        item.triggerTag !== null &&
        item.triggerTag !== undefined &&
        (item.triggerTag.toLowerCase().includes(cleanQuery) ||
          TRIGGER_TAG_LABELS[item.triggerTag]
            .toLowerCase()
            .includes(cleanQuery));
      if (!textMatch && !tagMatch) {
        return false;
      }
    }

    return true;
  });

  return sortAffirmationsForSos(filtered);
}

/**
 * Builds the ordered carousel deck for the SOS Urge Shield:
 * surfaces up to `maxPinned` (default 5) pinned cards first (prioritizing matching
 * triggerTag & habitId), followed by remaining active cards so users can cycle further.
 */
export function getSosCarouselDeck<T extends PersonalAffirmation>(
  affirmations: readonly T[],
  options: {
    triggerTag?: TriggerTag | null;
    habitId?: string | null;
    maxPinned?: number;
  } = {}
): T[] {
  const maxPinned = options.maxPinned ?? MAX_SOS_PINNED_AFFIRMATIONS;
  const active = affirmations.filter((item) => item.deletedAt === null);

  const scoreItem = (item: T): number => {
    let score = 0;
    if (options.triggerTag && item.triggerTag === options.triggerTag) {
      score += 4;
    }
    if (options.habitId && item.habitId === options.habitId) {
      score += 2;
    } else if (item.habitId === null) {
      score += 1;
    }
    return score;
  };

  const sortBucket = (bucket: T[]): T[] =>
    bucket.slice().sort((a, b) => {
      const scoreDiff = scoreItem(b) - scoreItem(a);
      if (scoreDiff !== 0) return scoreDiff;
      if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
      return a.id.localeCompare(b.id);
    });

  const pinned = sortBucket(active.filter((item) => item.isPinnedForSos));
  const unpinned = sortBucket(active.filter((item) => !item.isPinnedForSos));

  const frontPinned = pinned.slice(0, maxPinned);
  const overflowPinned = pinned.slice(maxPinned);

  return [...frontPinned, ...unpinned, ...overflowPinned];
}

export function incrementAffirmationPlayCount<T extends PersonalAffirmation>(
  affirmation: T,
  now = Date.now()
): T {
  return {
    ...affirmation,
    playCount: Math.max(0, affirmation.playCount) + 1,
    revision: affirmation.revision + 1,
    updatedAt: now,
  };
}

export function toggleAffirmationSosPin<T extends PersonalAffirmation>(
  affirmation: T,
  currentPinnedCount = 0,
  now = Date.now()
): { affirmation: T; changed: boolean; limitReached: boolean } {
  if (!affirmation.isPinnedForSos && currentPinnedCount >= MAX_SOS_PINNED_AFFIRMATIONS) {
    return {
      affirmation,
      changed: false,
      limitReached: true,
    };
  }
  return {
    affirmation: {
      ...affirmation,
      isPinnedForSos: !affirmation.isPinnedForSos,
      revision: affirmation.revision + 1,
      updatedAt: now,
    },
    changed: true,
    limitReached: false,
  };
}

export function createAffirmationRecord(
  input: CreateAffirmationInput,
  now = Date.now()
): PersonalAffirmation {
  const textContent = input.textContent.trim();
  const doodleStrokes = input.doodleStrokes
    ? sanitizeDoodleStrokes(input.doodleStrokes)
    : [];
  const doodleStrokesJson = serializeDoodleStrokes(doodleStrokes);

  const hasAudioFile =
    typeof input.audioFileName === 'string' &&
    input.audioFileName.trim().length > 0;
  const rawDuration = input.audioDurationMs ?? 0;
  const durationValidation = validateVoiceMemoDuration(rawDuration);
  const audioFileName =
    hasAudioFile && (durationValidation.valid || durationValidation.reason === 'too_long')
      ? input.audioFileName!.trim()
      : null;
  const audioDurationMs = audioFileName ? durationValidation.clampedMs : 0;

  return {
    id: input.id,
    habitId: input.habitId ?? null,
    textContent,
    audioFileName,
    audioDurationMs,
    audioSha256: audioFileName ? (input.audioSha256 ?? null) : null,
    doodleStrokes,
    doodleStrokesJson,
    triggerTag: input.triggerTag ?? null,
    isPinnedForSos: Boolean(input.isPinnedForSos),
    playCount: 0,
    revision: 1,
    updatedAt: now,
    deletedAt: null,
  };
}

export function softDeleteAffirmationRecord<T extends PersonalAffirmation>(
  affirmation: T,
  now = Date.now()
): T {
  return {
    ...affirmation,
    isPinnedForSos: false,
    deletedAt: now,
    revision: affirmation.revision + 1,
    updatedAt: now,
  };
}

export function buildOfflineVoiceFileName(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `affirmations/voice_${safeId}.m4a`;
}

export function formatAudioDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return '0:00';
  }
  const totalSec = Math.round(durationMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
