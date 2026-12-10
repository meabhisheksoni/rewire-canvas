import type { ThemeMode } from '../../theme/tokens.ts';
import {
  calculateMonthlyStats,
  getCanvasStage,
  parseCalendarDayIndex,
} from '../core/resilience.ts';
import type {
  CanvasStage,
  DailyLog,
  Habit,
  LogStatus,
  MonthlyStats,
  TriggerTag,
} from '../core/types.ts';

export type WeekStartDay = 'monday' | 'sunday';

export type CellVisualStatus = 'empty' | 'tick' | 'cross' | 'mixed';

export interface CellHabitStamp {
  habitId: string;
  status: LogStatus;
  colorHex: string;
  urgeIntensity: number;
  triggerTag: TriggerTag | null;
  hasNote: boolean;
}

export interface CalendarGridCell {
  key: string;
  inCurrentMonth: boolean;
  dayNumber: number | null;
  isoDate: string | null;
  isToday: boolean;
  isFuture: boolean;
  status: CellVisualStatus;
  habitStamps: CellHabitStamp[];
  hasNote: boolean;
  topTriggerTag: TriggerTag | null;
  accessibilityLabel: string;
}

export interface MuralStageDescriptor {
  stage: CanvasStage;
  title: string;
  subtitle: string;
  minTicks: number;
  maxTicks: number | null;
  unlockedLayers: readonly string[];
}

export interface CalendarMonthGrid {
  yearMonth: string;
  monthTitle: string;
  weekStartsOn: WeekStartDay;
  weekdayLabels: readonly string[];
  weeks: CalendarGridCell[][];
  days: CalendarGridCell[];
  summary: MonthlyStats;
  mural: MuralStageDescriptor;
  nextStageTicksNeeded: number;
}

export interface ShareDayDot {
  day: number;
  status: CellVisualStatus;
}

export interface ShareCanvasSummary {
  yearMonth: string;
  monthTitle: string;
  trackLabel: string;
  isPrivacyMasked: boolean;
  maskedHabitCount: number;
  tickCount: number;
  crossCount: number;
  winPercentage: number;
  canvasStage: CanvasStage;
  muralTitle: string;
  muralSubtitle: string;
  petName: string;
  themeMode: ThemeMode;
  dayDots: ShareDayDot[];
  headline: string;
  caption: string;
}

/**
 * Canonical 48x48 coordinate space for painterly stamp paths directly under each date.
 */
export const STAMP_VIEWBOX_SIZE = 48;

export const TICK_BRUSH_SVG_PATH =
  'M 10 25 C 14 29, 17 34, 20 36 C 25 27, 32 16, 39 10';
export const CROSS_STROKE_1_SVG_PATH = 'M 13 13 C 20 20, 28 28, 35 35';
export const CROSS_STROKE_2_SVG_PATH = 'M 35 12 C 28 20, 20 28, 12 36';
export const TODAY_HALO_SVG_PATH =
  'M 22 4 C 33 3, 42 10, 42 20 C 42 30, 33 36, 21 36 C 10 36, 4 29, 5 19 C 6 10, 13 5, 22 4';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;

export const MURAL_STAGE_DESCRIPTORS: readonly MuralStageDescriptor[] = [
  {
    stage: 0,
    title: 'Pencil Under-Drawing',
    subtitle: 'Soft graphite sketchbook hills & easel frame waiting for paint.',
    minTicks: 0,
    maxTicks: 2,
    unlockedLayers: ['pencil_hills', 'easel_outline', 'potted_outline'],
  },
  {
    stage: 1,
    title: 'First Watercolor Wash',
    subtitle: 'Morning sky & sage meadow washes bleed into the studio margins.',
    minTicks: 3,
    maxTicks: 6,
    unlockedLayers: [
      'pencil_hills',
      'easel_outline',
      'potted_outline',
      'sky_wash',
      'meadow_wash',
    ],
  },
  {
    stage: 2,
    title: 'Gouache Botanicals',
    subtitle: 'Hand-painted trees, warm hanging lanterns, and sprouting leaves.',
    minTicks: 7,
    maxTicks: 14,
    unlockedLayers: [
      'pencil_hills',
      'easel_outline',
      'potted_outline',
      'sky_wash',
      'meadow_wash',
      'gouache_trees',
      'warm_lanterns',
    ],
  },
  {
    stage: 3,
    title: 'Vibrant Studio Life',
    subtitle: 'Sunbeams, fluttering butterflies, and floating gold paint flecks.',
    minTicks: 15,
    maxTicks: 23,
    unlockedLayers: [
      'pencil_hills',
      'easel_outline',
      'potted_outline',
      'sky_wash',
      'meadow_wash',
      'gouache_trees',
      'warm_lanterns',
      'sunbeams',
      'butterflies',
    ],
  },
  {
    stage: 4,
    title: 'Masterpiece Gold-Leaf Frame',
    subtitle: 'Complete gilded sketchbook border archived for your Gallery Wall.',
    minTicks: 24,
    maxTicks: null,
    unlockedLayers: [
      'pencil_hills',
      'easel_outline',
      'potted_outline',
      'sky_wash',
      'meadow_wash',
      'gouache_trees',
      'warm_lanterns',
      'sunbeams',
      'butterflies',
      'gold_leaf_frame',
    ],
  },
] as const;

export function parseYearMonth(yearMonth: string): {
  year: number;
  month: number;
} {
  const match = YEAR_MONTH_RE.exec(yearMonth);
  if (!match) {
    throw new Error(`Invalid yearMonth "${yearMonth}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month in yearMonth "${yearMonth}".`);
  }
  return { year, month };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month: ${month}`);
  }
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

export function formatYearMonthTitle(yearMonth: string): string {
  const { year, month } = parseYearMonth(yearMonth);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const { year, month } = parseYearMonth(yearMonth);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonthIndex = ((totalMonths % 12) + 12) % 12;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonthIndex + 1).padStart(2, '0')}`;
}

export function getWeekdayHeaders(
  weekStartsOn: WeekStartDay = 'monday'
): readonly string[] {
  return weekStartsOn === 'sunday'
    ? (['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const)
    : (['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const);
}

export function getMuralStageDescriptor(
  stage: CanvasStage
): MuralStageDescriptor {
  return MURAL_STAGE_DESCRIPTORS[stage];
}

export function getNextStageTicksNeeded(tickCount: number): number {
  const stage = getCanvasStage(tickCount);
  if (stage === 0) return Math.max(0, 3 - tickCount);
  if (stage === 1) return Math.max(0, 7 - tickCount);
  if (stage === 2) return Math.max(0, 15 - tickCount);
  if (stage === 3) return Math.max(0, 24 - tickCount);
  return 0;
}

function deduplicateActiveMonthLogs(
  logs: readonly DailyLog[],
  yearMonth: string,
  activeHabitFilter: string
): DailyLog[] {
  const prefix = `${yearMonth}-`;
  const byHabitDate = new Map<string, DailyLog>();

  for (const log of logs) {
    if (log.deletedAt !== null) continue;
    if (!log.logDate.startsWith(prefix)) continue;
    if (activeHabitFilter !== 'all' && log.habitId !== activeHabitFilter) {
      continue;
    }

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

  return Array.from(byHabitDate.values());
}

function resolveCellStatus(stamps: readonly CellHabitStamp[]): CellVisualStatus {
  if (stamps.length === 0) return 'empty';
  let hasTick = false;
  let hasCross = false;
  for (const stamp of stamps) {
    if (stamp.status === 'tick') hasTick = true;
    else hasCross = true;
  }
  if (hasTick && hasCross) return 'mixed';
  return hasTick ? 'tick' : 'cross';
}

function formatDayAccessibilityLabel(
  isoDate: string,
  status: CellVisualStatus,
  isToday: boolean,
  hasNote: boolean
): string {
  const statusLabel =
    status === 'tick'
      ? 'Tick painted'
      : status === 'cross'
        ? 'Trigger cross painted'
        : status === 'mixed'
          ? 'Mixed habit stamps painted'
          : 'Unstamped';
  const todayPrefix = isToday ? 'Today, ' : '';
  const noteSuffix = hasNote ? ', has reflection note' : '';
  return `${todayPrefix}${isoDate}: ${statusLabel}${noteSuffix}`;
}

export function buildCalendarMonthGrid(input: {
  yearMonth: string;
  logs: readonly DailyLog[];
  habits?: readonly Habit[];
  activeHabitFilter?: string;
  todayIso?: string;
  weekStartsOn?: WeekStartDay;
}): CalendarMonthGrid {
  const {
    yearMonth,
    logs,
    habits = [],
    activeHabitFilter = 'all',
    todayIso,
    weekStartsOn = 'monday',
  } = input;

  const { year, month } = parseYearMonth(yearMonth);
  const daysInMonth = getDaysInMonth(year, month);
  const monthTitle = formatYearMonthTitle(yearMonth);

  const habitColorMap = new Map<string, string>();
  for (const habit of habits) {
    habitColorMap.set(habit.id, habit.colorHex);
  }

  const filteredLogs = deduplicateActiveMonthLogs(
    logs,
    yearMonth,
    activeHabitFilter
  );

  const logsByDate = new Map<string, DailyLog[]>();
  for (const log of filteredLogs) {
    const list = logsByDate.get(log.logDate);
    if (list) {
      list.push(log);
    } else {
      logsByDate.set(log.logDate, [log]);
    }
  }

  const todayDayIndex =
    todayIso !== undefined ? parseCalendarDayIndex(todayIso) : null;

  // Sunday = 0 .. Saturday = 6 in JS Date.getUTCDay()
  const firstDayUtcWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingEmptyCount =
    weekStartsOn === 'sunday'
      ? firstDayUtcWeekday
      : (firstDayUtcWeekday + 6) % 7;

  const days: CalendarGridCell[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${yearMonth}-${String(day).padStart(2, '0')}`;
    const dayLogs = logsByDate.get(isoDate) ?? [];
    const habitStamps: CellHabitStamp[] = dayLogs.map((log) => ({
      habitId: log.habitId,
      status: log.status,
      colorHex: habitColorMap.get(log.habitId) ?? '#2E8B6E',
      urgeIntensity: log.urgeIntensity,
      triggerTag: log.triggerTag,
      hasNote: log.note !== null && log.note.trim().length > 0,
    }));

    const status = resolveCellStatus(habitStamps);
    const hasNote = habitStamps.some((s) => s.hasNote);
    const firstTrigger =
      habitStamps.find((s) => s.triggerTag !== null)?.triggerTag ?? null;
    const isToday = todayIso !== undefined && isoDate === todayIso;
    const isFuture =
      todayDayIndex !== null &&
      parseCalendarDayIndex(isoDate) > todayDayIndex;

    days.push({
      key: isoDate,
      inCurrentMonth: true,
      dayNumber: day,
      isoDate,
      isToday,
      isFuture,
      status,
      habitStamps,
      hasNote,
      topTriggerTag: firstTrigger,
      accessibilityLabel: formatDayAccessibilityLabel(
        isoDate,
        status,
        isToday,
        hasNote
      ),
    });
  }

  const flatCells: CalendarGridCell[] = [];
  for (let i = 0; i < leadingEmptyCount; i++) {
    flatCells.push({
      key: `${yearMonth}-lead-${i}`,
      inCurrentMonth: false,
      dayNumber: null,
      isoDate: null,
      isToday: false,
      isFuture: false,
      status: 'empty',
      habitStamps: [],
      hasNote: false,
      topTriggerTag: null,
      accessibilityLabel: '',
    });
  }

  flatCells.push(...days);

  const trailingRemainder = flatCells.length % 7;
  if (trailingRemainder !== 0) {
    const trailingCount = 7 - trailingRemainder;
    for (let i = 0; i < trailingCount; i++) {
      flatCells.push({
        key: `${yearMonth}-trail-${i}`,
        inCurrentMonth: false,
        dayNumber: null,
        isoDate: null,
        isToday: false,
        isFuture: false,
        status: 'empty',
        habitStamps: [],
        hasNote: false,
        topTriggerTag: null,
        accessibilityLabel: '',
      });
    }
  }

  const weeks: CalendarGridCell[][] = [];
  for (let i = 0; i < flatCells.length; i += 7) {
    weeks.push(flatCells.slice(i, i + 7));
  }

  const summary = calculateMonthlyStats(filteredLogs, { asOfDate: todayIso });
  const mural = getMuralStageDescriptor(summary.canvasStage);

  return {
    yearMonth,
    monthTitle,
    weekStartsOn,
    weekdayLabels: getWeekdayHeaders(weekStartsOn),
    weeks,
    days,
    summary,
    mural,
    nextStageTicksNeeded: getNextStageTicksNeeded(summary.tickCount),
  };
}

export function buildShareCanvasSummary(input: {
  yearMonth: string;
  logs: readonly DailyLog[];
  habits?: readonly Habit[];
  activeHabitFilter?: string;
  includeHabitTitles?: boolean;
  petName?: string;
  themeMode?: ThemeMode;
}): ShareCanvasSummary {
  const {
    yearMonth,
    logs,
    habits = [],
    activeHabitFilter = 'all',
    includeHabitTitles = false,
    petName = 'Pip',
    themeMode = 'daylight',
  } = input;

  const grid = buildCalendarMonthGrid({
    yearMonth,
    logs,
    habits,
    activeHabitFilter,
  });

  const activeHabits = habits.filter((h) => !h.isArchived && h.deletedAt === null);
  const selectedHabit =
    activeHabitFilter === 'all'
      ? null
      : activeHabits.find((h) => h.id === activeHabitFilter) ?? null;

  let trackLabel: string;
  let maskedHabitCount = 0;

  if (includeHabitTitles) {
    if (selectedHabit) {
      trackLabel = selectedHabit.title;
    } else if (activeHabits.length > 0) {
      trackLabel = activeHabits.map((h) => h.title).join(' · ');
    } else {
      trackLabel = 'Personal Canvas';
    }
  } else {
    maskedHabitCount = selectedHabit ? 1 : Math.max(1, activeHabits.length);
    trackLabel =
      selectedHabit || activeHabitFilter !== 'all'
        ? 'Private Rewire Track'
        : 'Personal Studio Canvas';
  }

  const dayDots: ShareDayDot[] = grid.days.map((cell) => ({
    day: cell.dayNumber ?? 0,
    status: cell.status,
  }));

  const winText =
    grid.summary.tickCount + grid.summary.crossCount === 0
      ? 'Ready to paint'
      : `${grid.summary.winPercentage}% Win`;

  return {
    yearMonth,
    monthTitle: grid.monthTitle,
    trackLabel,
    isPrivacyMasked: !includeHabitTitles,
    maskedHabitCount,
    tickCount: grid.summary.tickCount,
    crossCount: grid.summary.crossCount,
    winPercentage: grid.summary.winPercentage,
    canvasStage: grid.summary.canvasStage,
    muralTitle: grid.mural.title,
    muralSubtitle: grid.mural.subtitle,
    petName,
    themeMode,
    dayDots,
    headline: `${grid.monthTitle} · ${winText}`,
    caption: `${grid.summary.tickCount} Clear Days · Stage ${grid.summary.canvasStage}: ${grid.mural.title}`,
  };
}
