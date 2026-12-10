/**
 * Canonical M1 Domain Types for Rewire Canvas
 * Pure TypeScript definitions shared across persistence, resilience math, and UI.
 */

export type HabitCategory = 'porn' | 'procrastination' | 'smoking' | 'custom';

export type LogStatus = 'tick' | 'cross';

export type TriggerTag =
  | 'boredom'
  | 'stress'
  | 'late_night'
  | 'social'
  | 'fatigue'
  | 'loneliness'
  | 'other';

export type CompanionMood =
  | 'calm'
  | 'cheering'
  | 'comforting'
  | 'shielding'
  | 'sleeping';

export type CanvasStage = 0 | 1 | 2 | 3 | 4;

export type UrgeToolUsed =
  | 'breath_canvas'
  | 'bubble_pop'
  | 'ink_doodle'
  | 'dot_dash'
  | 'sos_affirmation';

export type UrgeOutcome = 'surfed' | 'relapsed' | 'paused';

export interface Habit {
  id: string;
  title: string;
  category: HabitCategory;
  colorHex: string;
  iconKey: string;
  targetDays: number;
  isArchived: boolean;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface DailyLog {
  id: string;
  habitId: string;
  /** ISO calendar date 'YYYY-MM-DD' in user's local calendar day */
  logDate: string;
  status: LogStatus;
  /** Optional 0..5 urge intensity reflection */
  urgeIntensity: number;
  triggerTag: TriggerTag | null;
  note: string | null;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Affirmation {
  id: string;
  habitId: string | null;
  textContent: string;
  audioFileName: string | null;
  audioDurationMs: number;
  isPinnedForSos: boolean;
  playCount: number;
  revision: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface CompanionState {
  id: string;
  petName: string;
  species: string;
  /** Accumulated Pigment Drops / XP */
  xp: number;
  moodState: CompanionMood;
  unlockedBrushes: string[];
  canvasSeed: number;
  revision: number;
  updatedAt: number;
}

export interface UrgeSession {
  id: string;
  habitId: string | null;
  toolUsed: UrgeToolUsed;
  durationSec: number;
  outcome: UrgeOutcome;
  createdAt: number;
  revision: number;
  updatedAt: number;
}

export interface MonthlyStats {
  tickCount: number;
  crossCount: number;
  winPercentage: number;
  currentClearRun: number;
  bestClearRun: number;
  canvasStage: CanvasStage;
  triggerInsightCount: number;
}

export interface SyncMetaRecord {
  key: string;
  value: string;
}
