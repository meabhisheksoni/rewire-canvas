import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CROSS_STROKE_1_SVG_PATH,
  CROSS_STROKE_2_SVG_PATH,
  MURAL_STAGE_DESCRIPTORS,
  TICK_BRUSH_SVG_PATH,
  TODAY_HALO_SVG_PATH,
  buildCalendarMonthGrid,
  buildShareCanvasSummary,
  formatYearMonthTitle,
  getDaysInMonth,
  getMuralStageDescriptor,
  getNextStageTicksNeeded,
  isLeapYear,
  shiftYearMonth,
} from '../calendarGrid.ts';
import { createDefaultPresetHabits, stampDailyLog } from '../../core/resilience.ts';
import type { DailyLog } from '../../core/types.ts';

function makeLog(
  day: number,
  status: 'tick' | 'cross',
  overrides: Partial<DailyLog> = {}
): DailyLog {
  const yearMonth = overrides.logDate?.slice(0, 7) ?? '2026-12';
  const padded = String(day).padStart(2, '0');
  const habitId = overrides.habitId ?? 'preset_no_porn';
  const logDate = overrides.logDate ?? `${yearMonth}-${padded}`;
  return {
    id: `${habitId}_${logDate}`,
    habitId,
    logDate,
    status,
    urgeIntensity: 0,
    triggerTag: null,
    note: null,
    revision: 1,
    updatedAt: 1_700_000_000_000 + day,
    deletedAt: null,
    ...overrides,
  };
}

test('Calendar month grid aligns weeks cleanly and handles leap years', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2026), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);

  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 2), 28);
  assert.equal(getDaysInMonth(2000, 2), 29);
  assert.equal(getDaysInMonth(1900, 2), 28);

  // Feb 2024 starts on Thursday (Mon=0, Tue=1, Wed=2, Thu=3 -> 3 leading cells on Monday-start)
  const leapFebGrid = buildCalendarMonthGrid({
    yearMonth: '2024-02',
    logs: [],
    todayIso: '2024-02-29',
    weekStartsOn: 'monday',
  });
  assert.equal(leapFebGrid.monthTitle, 'February 2024');
  assert.equal(leapFebGrid.days.length, 29);
  assert.equal(leapFebGrid.days[28]?.isoDate, '2024-02-29');
  assert.equal(leapFebGrid.days[28]?.isToday, true);
  assert.equal(leapFebGrid.weeks.length, 5);
  assert.equal(leapFebGrid.weeks[0]?.filter((c) => !c.inCurrentMonth).length, 3);
  for (const week of leapFebGrid.weeks) {
    assert.equal(week.length, 7);
  }

  // Sunday-start February 2026 starts on Sunday (0 leading cells, exactly 4 weeks = 28 days)
  const feb2026Sunday = buildCalendarMonthGrid({
    yearMonth: '2026-02',
    logs: [],
    weekStartsOn: 'sunday',
  });
  assert.equal(feb2026Sunday.days.length, 28);
  assert.equal(feb2026Sunday.weeks.length, 4);
  assert.deepEqual(feb2026Sunday.weekdayLabels, ['S', 'M', 'T', 'W', 'T', 'F', 'S']);

  assert.equal(formatYearMonthTitle('2026-12'), 'December 2026');
  assert.equal(shiftYearMonth('2026-01', -1), '2025-12');
  assert.equal(shiftYearMonth('2026-12', 1), '2027-01');
});

test('5-stage mural progression and non-destructive cross updates', () => {
  assert.equal(MURAL_STAGE_DESCRIPTORS.length, 5);
  assert.equal(getMuralStageDescriptor(0).title, 'Pencil Under-Drawing');
  assert.equal(getMuralStageDescriptor(4).title, 'Masterpiece Gold-Leaf Frame');
  assert.equal(getNextStageTicksNeeded(0), 3);
  assert.equal(getNextStageTicksNeeded(3), 4);
  assert.equal(getNextStageTicksNeeded(14), 1);
  assert.equal(getNextStageTicksNeeded(24), 0);

  let logs: DailyLog[] = [];
  for (let d = 1; d <= 7; d++) {
    logs = stampDailyLog(logs, makeLog(d, 'tick'));
  }

  const stage2Grid = buildCalendarMonthGrid({
    yearMonth: '2026-12',
    logs,
    todayIso: '2026-12-10',
  });
  assert.equal(stage2Grid.summary.canvasStage, 2);
  assert.equal(stage2Grid.mural.stage, 2);
  assert.equal(stage2Grid.nextStageTicksNeeded, 8);
  assert.equal(stage2Grid.days[14]?.isFuture, true);

  // Stamp cross on day 8 with trigger note — stage 2 remains intact
  logs = stampDailyLog(
    logs,
    makeLog(8, 'cross', { triggerTag: 'late_night', note: 'Tired at 11pm' })
  );
  const afterCross = buildCalendarMonthGrid({
    yearMonth: '2026-12',
    logs,
    todayIso: '2026-12-10',
  });
  assert.equal(afterCross.summary.canvasStage, 2);
  assert.equal(afterCross.summary.tickCount, 7);
  assert.equal(afterCross.summary.crossCount, 1);
  assert.equal(afterCross.days[7]?.status, 'cross');
  assert.equal(afterCross.days[7]?.hasNote, true);
  assert.equal(afterCross.days[7]?.topTriggerTag, 'late_night');
});

test('Calendar cell status distinguishes single-habit filter vs multi-habit mixed view and ignores soft deletes', () => {
  const habits = createDefaultPresetHabits(1_700_000_000_000);
  const logs: DailyLog[] = [
    makeLog(5, 'tick', { habitId: 'preset_no_porn' }),
    makeLog(5, 'cross', { habitId: 'preset_smoke_free', triggerTag: 'stress' }),
    makeLog(6, 'tick', { habitId: 'preset_no_porn' }),
    makeLog(7, 'cross', {
      habitId: 'preset_no_porn',
      deletedAt: 1_700_000_999_999,
    }),
  ];

  const allView = buildCalendarMonthGrid({
    yearMonth: '2026-12',
    logs,
    habits,
    activeHabitFilter: 'all',
  });
  assert.equal(allView.days[4]?.status, 'mixed');
  assert.equal(allView.days[4]?.habitStamps.length, 2);
  assert.equal(allView.days[5]?.status, 'tick');
  assert.equal(allView.days[6]?.status, 'empty');

  const singleView = buildCalendarMonthGrid({
    yearMonth: '2026-12',
    logs,
    habits,
    activeHabitFilter: 'preset_no_porn',
  });
  assert.equal(singleView.days[4]?.status, 'tick');
  assert.equal(singleView.days[4]?.habitStamps.length, 1);

  // Brush SVG paths exist for Skia renderer
  assert.ok(TICK_BRUSH_SVG_PATH.startsWith('M '));
  assert.ok(CROSS_STROKE_1_SVG_PATH.startsWith('M '));
  assert.ok(CROSS_STROKE_2_SVG_PATH.startsWith('M '));
  assert.ok(TODAY_HALO_SVG_PATH.startsWith('M '));
});

test('Privacy-safe share poster summary hides sensitive habit names and private notes by default', () => {
  const habits = createDefaultPresetHabits(1_700_000_000_000);
  const logs: DailyLog[] = [
    makeLog(1, 'tick', { habitId: 'preset_no_porn' }),
    makeLog(2, 'tick', { habitId: 'preset_no_porn' }),
    makeLog(3, 'tick', { habitId: 'preset_no_porn' }),
    makeLog(4, 'cross', {
      habitId: 'preset_no_porn',
      triggerTag: 'late_night',
      note: 'Secret personal reflection note',
    }),
  ];

  const masked = buildShareCanvasSummary({
    yearMonth: '2026-12',
    logs,
    habits,
    activeHabitFilter: 'preset_no_porn',
    petName: 'Pip',
    themeMode: 'twilight',
  });

  assert.equal(masked.isPrivacyMasked, true);
  assert.equal(masked.trackLabel, 'Private Rewire Track');
  assert.equal(masked.tickCount, 3);
  assert.equal(masked.crossCount, 1);
  assert.equal(masked.winPercentage, 75);
  assert.equal(masked.canvasStage, 1);
  assert.equal(masked.dayDots.length, 31);

  const serialized = JSON.stringify(masked);
  assert.equal(serialized.includes('No Porn'), false);
  assert.equal(serialized.includes('Smoke-Free'), false);
  assert.equal(serialized.includes('Secret personal reflection note'), false);

  // Explicit opt-in allows showing habit titles while still excluding private notes
  const unmasked = buildShareCanvasSummary({
    yearMonth: '2026-12',
    logs,
    habits,
    activeHabitFilter: 'preset_no_porn',
    includeHabitTitles: true,
  });
  assert.equal(unmasked.isPrivacyMasked, false);
  assert.equal(unmasked.trackLabel, 'No Porn');
  assert.equal(
    JSON.stringify(unmasked).includes('Secret personal reflection note'),
    false
  );
});
