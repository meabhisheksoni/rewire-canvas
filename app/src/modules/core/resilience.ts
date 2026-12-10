import { DAYLIGHT_TOKENS } from '../../theme/tokens.ts';
import type {
  Affirmation,
  CanvasStage,
  DailyLog,
  Habit,
  MonthlyStats,
  UrgeSession,
} from './types.ts';

export const PIGMENT_REWARDS = {
  TICK: 10,
  CROSS_TRIGGER_REFLECTION: 5,
  URGE_SESSION_SURFED: 15,
  AFFIRMATION_SAVED: 8,
} as const;

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Converts a 'YYYY-MM-DD' local calendar date string into a deterministic UTC day index.
 */
export function parseCalendarDayIndex(isoDate: string): number {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO calendar date: "${isoDate}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: "${isoDate}".`);
  }
  return Math.floor(utc / MS_PER_DAY);
}

/**
 * Maps cumulative monthly tick count to Canvas Painting Evolution stage (0..4).
 * 0-2 -> 0 (Pencil Under-Drawing)
 * 3-6 -> 1 (First Watercolor Wash)
 * 7-14 -> 2 (Gouache Botanicals)
 * 15-23 -> 3 (Vibrant Studio Life)
 * 24+ -> 4 (Masterpiece Frame)
 */
export function getCanvasStage(tickCount: number): CanvasStage {
  if (tickCount >= 24) return 4;
  if (tickCount >= 15) return 3;
  if (tickCount >= 7) return 2;
  if (tickCount >= 3) return 1;
  return 0;
}

/**
 * Pure immutable helper to stamp or update a daily log by (habitId, logDate).
 * Stamping a cross on a date preserves all ticks on other dates and never wipes Canvas Stage.
 */
export function stampDailyLog(
  logs: readonly DailyLog[],
  incoming: DailyLog
): DailyLog[] {
  const next = logs.filter(
    (entry) =>
      !(entry.habitId === incoming.habitId && entry.logDate === incoming.logDate)
  );
  next.push(incoming);
  return next;
}

/**
 * Aggregates non-destructive monthly resilience metrics from daily logs.
 * Ignores soft-deleted rows (deletedAt !== null).
 */
export function calculateMonthlyStats(
  logs: readonly DailyLog[],
  options?: { asOfDate?: string }
): MonthlyStats {
  const activeLogs = logs.filter((log) => log.deletedAt === null);

  // Deduplicate same (habitId, logDate) by highest revision / updatedAt
  const byHabitDate = new Map<string, DailyLog>();
  for (const log of activeLogs) {
    const key = `${log.habitId}::${log.logDate}`;
    const existing = byHabitDate.get(key);
    if (
      !existing ||
      log.revision > existing.revision ||
      (log.revision === existing.revision && log.updatedAt >= existing.updatedAt)
    ) {
      byHabitDate.set(key, log);
    }
  }

  let triggerInsightCount = 0;
  const byDay = new Map<
    string,
    { dayIndex: number; hasCross: boolean; hasTick: boolean }
  >();

  for (const log of byHabitDate.values()) {
    const dayIndex = parseCalendarDayIndex(log.logDate);
    if (
      log.status === 'cross' &&
      (log.triggerTag !== null ||
        (log.note !== null && log.note.trim().length > 0))
    ) {
      triggerInsightCount += 1;
    }

    const currentDay = byDay.get(log.logDate) ?? {
      dayIndex,
      hasCross: false,
      hasTick: false,
    };
    if (log.status === 'cross') {
      currentDay.hasCross = true;
    } else {
      currentDay.hasTick = true;
    }
    byDay.set(log.logDate, currentDay);
  }

  const orderedDays = Array.from(byDay.values()).sort(
    (a, b) => a.dayIndex - b.dayIndex
  );

  let tickCount = 0;
  let crossCount = 0;
  let runningClear = 0;
  let bestClearRun = 0;
  let lastTickDayIndex: number | null = null;

  for (const day of orderedDays) {
    if (day.hasCross) {
      crossCount += 1;
      runningClear = 0;
      lastTickDayIndex = null;
    } else if (day.hasTick) {
      tickCount += 1;
      if (lastTickDayIndex !== null && day.dayIndex === lastTickDayIndex + 1) {
        runningClear += 1;
      } else {
        runningClear = 1;
      }
      lastTickDayIndex = day.dayIndex;
      if (runningClear > bestClearRun) {
        bestClearRun = runningClear;
      }
    }
  }

  let currentClearRun = runningClear;
  if (options?.asOfDate !== undefined) {
    const asOfDayIndex = parseCalendarDayIndex(options.asOfDate);
    if (
      lastTickDayIndex === null ||
      asOfDayIndex < lastTickDayIndex ||
      asOfDayIndex - lastTickDayIndex > 1
    ) {
      currentClearRun = 0;
    }
  }

  const totalStamped = tickCount + crossCount;
  const winPercentage =
    totalStamped === 0 ? 0 : Math.round((tickCount / totalStamped) * 100);

  return {
    tickCount,
    crossCount,
    winPercentage,
    currentClearRun,
    bestClearRun,
    canvasStage: getCanvasStage(tickCount),
    triggerInsightCount,
  };
}

export function calculatePigmentDropsForLog(
  log: Pick<DailyLog, 'status' | 'triggerTag' | 'note' | 'deletedAt'>
): number {
  if (log.deletedAt !== null) return 0;
  if (log.status === 'tick') return PIGMENT_REWARDS.TICK;
  const hasReflection =
    log.triggerTag !== null ||
    (log.note !== null && log.note.trim().length > 0);
  return hasReflection ? PIGMENT_REWARDS.CROSS_TRIGGER_REFLECTION : 0;
}

export function calculatePigmentDropsForSession(
  session: Pick<UrgeSession, 'outcome'>
): number {
  return session.outcome === 'surfed'
    ? PIGMENT_REWARDS.URGE_SESSION_SURFED
    : 0;
}

export function calculatePigmentDropsForAffirmation(
  affirmation: Pick<Affirmation, 'deletedAt'>
): number {
  return affirmation.deletedAt === null ? PIGMENT_REWARDS.AFFIRMATION_SAVED : 0;
}

export function calculateTotalPigmentDrops(input: {
  logs?: readonly DailyLog[];
  urgeSessions?: readonly UrgeSession[];
  affirmations?: readonly Affirmation[];
}): number {
  let total = 0;
  if (input.logs) {
    for (const log of input.logs) {
      total += calculatePigmentDropsForLog(log);
    }
  }
  if (input.urgeSessions) {
    for (const session of input.urgeSessions) {
      total += calculatePigmentDropsForSession(session);
    }
  }
  if (input.affirmations) {
    for (const affirmation of input.affirmations) {
      total += calculatePigmentDropsForAffirmation(affirmation);
    }
  }
  return total;
}

export function createDefaultPresetHabits(now = Date.now()): Habit[] {
  return [
    {
      id: 'preset_no_porn',
      title: 'No Porn',
      category: 'porn',
      colorHex: DAYLIGHT_TOKENS.pigment.indigo,
      iconKey: 'shield',
      targetDays: 90,
      isArchived: false,
      revision: 1,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'preset_anti_procrastination',
      title: 'Anti-Procrastination',
      category: 'procrastination',
      colorHex: DAYLIGHT_TOKENS.pigment.gold,
      iconKey: 'zap',
      targetDays: 90,
      isArchived: false,
      revision: 1,
      updatedAt: now + 1,
      deletedAt: null,
    },
    {
      id: 'preset_smoke_free',
      title: 'Smoke-Free',
      category: 'smoking',
      colorHex: DAYLIGHT_TOKENS.pigment.emerald,
      iconKey: 'leaf',
      targetDays: 90,
      isArchived: false,
      revision: 1,
      updatedAt: now + 2,
      deletedAt: null,
    },
  ];
}
