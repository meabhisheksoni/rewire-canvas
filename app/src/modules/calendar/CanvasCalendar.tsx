import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Path,
  RoundedRect,
  Shader,
  Skia,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  MOTION_TOKENS,
  TYPOGRAPHY_TOKENS,
  getThemePalette,
  type CanvasThemePalette,
  type ThemeMode,
} from '../../theme/tokens.ts';
import type {
  DailyLog,
  Habit,
  LogStatus,
  TriggerTag,
} from '../core/types.ts';
import {
  CROSS_STROKE_1_SVG_PATH,
  CROSS_STROKE_2_SVG_PATH,
  STAMP_VIEWBOX_SIZE,
  TICK_BRUSH_SVG_PATH,
  TODAY_HALO_SVG_PATH,
  buildCalendarMonthGrid,
  shiftYearMonth,
  type CalendarGridCell,
  type WeekStartDay,
} from './calendarGrid.ts';
import { ProgressiveMural } from './ProgressiveMural.tsx';

export interface StampDayPayload {
  habitId: string;
  logDate: string;
  status: LogStatus;
  urgeIntensity?: number;
  triggerTag?: TriggerTag | null;
  note?: string | null;
}

export interface CanvasCalendarProps {
  yearMonth: string;
  todayIso: string;
  habits: readonly Habit[];
  logs: readonly DailyLog[];
  activeHabitFilter: string;
  themeMode: ThemeMode;
  weekStartsOn?: WeekStartDay;
  onChangeYearMonth: (nextYearMonth: string) => void;
  onSelectHabitFilter: (habitIdOrAll: string) => void;
  onStampDay: (payload: StampDayPayload) => void;
  onClearDay?: (habitId: string, logDate: string) => void;
  onRequestShare?: () => void;
}

const PAPER_GRAIN_SKSL = (() => {
  try {
    return Skia.RuntimeEffect.Make(`
      uniform float2 u_resolution;
      uniform half4 u_baseColor;
      uniform float u_seed;

      float hash(float2 p) {
        return fract(sin(dot(p, float2(127.1, 311.7)) + u_seed) * 43758.5453123);
      }

      half4 main(float2 xy) {
        float2 uv = xy / max(u_resolution, float2(1.0, 1.0));
        float fineGrain = (hash(floor(xy * 0.75)) - 0.5) * 0.04;
        float fiber = sin(uv.x * 42.0 + hash(float2(uv.y, 1.0)) * 2.0) * 0.008;
        half3 col = u_baseColor.rgb + fineGrain + fiber;
        return half4(clamp(col, 0.0, 1.0), u_baseColor.a);
      }
    `);
  } catch {
    return null;
  }
})();

const TRIGGER_CHIPS: ReadonlyArray<{ tag: TriggerTag; label: string }> = [
  { tag: 'boredom', label: 'Boredom' },
  { tag: 'stress', label: 'Stress' },
  { tag: 'late_night', label: 'Late Night' },
  { tag: 'loneliness', label: 'Loneliness' },
  { tag: 'social', label: 'Social' },
  { tag: 'fatigue', label: 'Fatigue' },
];

function hexToRgbTuple(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.97, 0.95, 0.91, 1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b, 1];
}

interface DayStampCellProps {
  cell: CalendarGridCell;
  cellWidth: number;
  cellHeight: number;
  isSelected: boolean;
  palette: CanvasThemePalette;
  onPress: (cell: CalendarGridCell) => void;
  onLongPress: (cell: CalendarGridCell) => void;
}

function CalendarDayCell({
  cell,
  cellWidth,
  cellHeight,
  isSelected,
  palette,
  onPress,
  onLongPress,
}: DayStampCellProps) {
  const stroke1Progress = useSharedValue(cell.status === 'empty' ? 0 : 1);
  const stroke2Progress = useSharedValue(cell.status === 'cross' || cell.status === 'mixed' ? 1 : 0);
  const cellScale = useSharedValue(1);

  const paths = useMemo(() => {
    try {
      return {
        tick: Skia.Path.MakeFromSVGString(TICK_BRUSH_SVG_PATH),
        cross1: Skia.Path.MakeFromSVGString(CROSS_STROKE_1_SVG_PATH),
        cross2: Skia.Path.MakeFromSVGString(CROSS_STROKE_2_SVG_PATH),
        halo: Skia.Path.MakeFromSVGString(TODAY_HALO_SVG_PATH),
      };
    } catch {
      return { tick: null, cross1: null, cross2: null, halo: null };
    }
  }, []);

  useEffect(() => {
    if (!cell.inCurrentMonth) return;

    cellScale.value = withSequence(
      withTiming(0.94, { duration: MOTION_TOKENS.stampTimingMs.pressCompress }),
      withSpring(1, MOTION_TOKENS.paperSpring)
    );

    if (cell.status === 'empty') {
      stroke1Progress.value = withTiming(0, { duration: 150 });
      stroke2Progress.value = withTiming(0, { duration: 150 });
    } else if (cell.status === 'tick') {
      stroke2Progress.value = 0;
      stroke1Progress.value = 0;
      stroke1Progress.value = withTiming(1, {
        duration: MOTION_TOKENS.stampTimingMs.tickDraw,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      stroke1Progress.value = 0;
      stroke2Progress.value = 0;
      stroke1Progress.value = withTiming(1, {
        duration: MOTION_TOKENS.stampTimingMs.crossStroke1,
        easing: Easing.out(Easing.quad),
      });
      stroke2Progress.value = withSequence(
        withTiming(0, { duration: 120 }),
        withTiming(1, {
          duration: MOTION_TOKENS.stampTimingMs.crossStroke2,
          easing: Easing.out(Easing.quad),
        })
      );
    }
  }, [cell.inCurrentMonth, cell.status, cellScale, stroke1Progress, stroke2Progress]);

  const groupTransform = useDerivedValue(() => [{ scale: cellScale.value }]);

  if (!cell.inCurrentMonth || cell.dayNumber === null) {
    return <View style={{ width: cellWidth, height: cellHeight }} />;
  }

  const stampWellSize = Math.min(cellWidth - 4, Math.floor(cellHeight * 0.58));
  const scaleFactor = stampWellSize / STAMP_VIEWBOX_SIZE;
  const wellBg =
    cell.status === 'tick'
      ? palette.mode === 'twilight'
        ? 'rgba(79, 184, 148, 0.14)'
        : 'rgba(46, 139, 110, 0.10)'
      : cell.status === 'cross'
        ? palette.mode === 'twilight'
          ? 'rgba(224, 134, 112, 0.14)'
          : 'rgba(209, 107, 84, 0.11)'
        : palette.parchment;

  return (
    <Pressable
      disabled={cell.isFuture}
      onPress={() => onPress(cell)}
      onLongPress={() => onLongPress(cell)}
      delayLongPress={420}
      accessibilityRole="button"
      accessibilityLabel={cell.accessibilityLabel}
      accessibilityState={{ disabled: cell.isFuture, selected: isSelected }}
      style={[
        styles.dayCell,
        {
          width: cellWidth,
          height: cellHeight,
          opacity: cell.isFuture ? 0.38 : 1,
          borderColor: isSelected
            ? palette.gold
            : cell.isToday
              ? palette.gold
              : 'transparent',
          borderWidth: isSelected ? 1.5 : cell.isToday ? 1 : 0,
          backgroundColor: isSelected ? palette.card : 'transparent',
        },
      ]}
    >
      {/* Top 40%: Tabular Date Numeral above the stamp well */}
      <View style={styles.dayNumeralZone}>
        {cell.isToday && paths.halo && (
          <Canvas style={styles.todayHaloCanvas}>
            <Group transform={[{ scale: 0.68 }]}>
              <Path
                path={paths.halo}
                style="stroke"
                strokeWidth={2.2}
                color={palette.gold}
              />
            </Group>
          </Canvas>
        )}
        <Text
          style={[
            styles.dayNumeral,
            {
              color: cell.isToday ? palette.inkPrimary : palette.inkSecondary,
              fontWeight: cell.isToday ? '800' : '600',
            },
          ]}
        >
          {cell.dayNumber}
        </Text>
      </View>

      {/* Bottom 60%: Dedicated Painterly Stamp Well directly underneath each date */}
      <View
        style={[
          styles.stampWell,
          {
            width: stampWellSize,
            height: stampWellSize,
            backgroundColor: wellBg,
            borderColor:
              cell.status === 'empty'
                ? palette.inkSecondary + '33'
                : 'transparent',
          },
        ]}
      >
        <Canvas style={{ width: stampWellSize, height: stampWellSize }}>
          <Group
            transform={groupTransform}
            origin={{ x: stampWellSize / 2, y: stampWellSize / 2 }}
          >
            <Group transform={[{ scale: scaleFactor }]}>
              {(cell.status === 'tick' || cell.status === 'mixed') &&
                paths.tick && (
                  <Group>
                    <Path
                      path={paths.tick}
                      style="stroke"
                      strokeWidth={7.5}
                      strokeCap="round"
                      strokeJoin="round"
                      color={palette.emerald + '38'}
                      start={0}
                      end={stroke1Progress}
                    >
                      <BlurMask blur={2.4} style="normal" />
                    </Path>
                    <Path
                      path={paths.tick}
                      style="stroke"
                      strokeWidth={4.4}
                      strokeCap="round"
                      strokeJoin="round"
                      color={palette.emerald}
                      start={0}
                      end={stroke1Progress}
                    />
                  </Group>
                )}

              {(cell.status === 'cross' || cell.status === 'mixed') &&
                paths.cross1 &&
                paths.cross2 && (
                  <Group>
                    <Path
                      path={paths.cross1}
                      style="stroke"
                      strokeWidth={3.8}
                      strokeCap="round"
                      color={palette.terracotta}
                      start={0}
                      end={stroke1Progress}
                    />
                    <Path
                      path={paths.cross2}
                      style="stroke"
                      strokeWidth={3.8}
                      strokeCap="round"
                      color={palette.terracotta}
                      start={0}
                      end={stroke2Progress}
                    />
                  </Group>
                )}

              {cell.status === 'empty' && (
                <Circle
                  cx={24}
                  cy={24}
                  r={2.5}
                  color={palette.inkSecondary + '40'}
                />
              )}
            </Group>
          </Group>
        </Canvas>
      </View>

      {/* Multi-habit pigment dots or reflection note pip */}
      {(cell.habitStamps.length > 1 || cell.hasNote) && (
        <View style={styles.cellMetaRow}>
          {cell.habitStamps.slice(0, 3).map((stamp) => (
            <View
              key={stamp.habitId}
              style={[
                styles.habitDot,
                {
                  backgroundColor:
                    stamp.status === 'tick' ? stamp.colorHex : palette.terracotta,
                },
              ]}
            />
          ))}
          {cell.hasNote && (
            <View
              style={[styles.notePip, { backgroundColor: palette.gold }]}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Painterly Sketchbook Calendar with Date Numerals above and Tick/Cross stamp wells below.
 */
export function CanvasCalendar({
  yearMonth,
  todayIso,
  habits,
  logs,
  activeHabitFilter,
  themeMode,
  weekStartsOn = 'monday',
  onChangeYearMonth,
  onSelectHabitFilter,
  onStampDay,
  onClearDay,
  onRequestShare,
}: CanvasCalendarProps) {
  const palette = getThemePalette(themeMode);
  const { width: screenWidth } = useWindowDimensions();

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.isArchived && h.deletedAt === null),
    [habits]
  );

  const grid = useMemo(
    () =>
      buildCalendarMonthGrid({
        yearMonth,
        logs,
        habits: activeHabits,
        activeHabitFilter,
        todayIso,
        weekStartsOn,
      }),
    [yearMonth, logs, activeHabits, activeHabitFilter, todayIso, weekStartsOn]
  );

  const [selectedCell, setSelectedCell] = useState<CalendarGridCell | null>(null);
  const [quickPillHabitId, setQuickPillHabitId] = useState<string | null>(null);
  const [recentCrossTarget, setRecentCrossTarget] = useState<{
    habitId: string;
    logDate: string;
  } | null>(null);
  const [sketchCardDate, setSketchCardDate] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftIntensity, setDraftIntensity] = useState(2);
  const [draftTrigger, setDraftTrigger] = useState<TriggerTag | null>(null);

  const targetHabitId = useMemo(() => {
    if (activeHabitFilter !== 'all') return activeHabitFilter;
    if (quickPillHabitId && activeHabits.some((h) => h.id === quickPillHabitId)) {
      return quickPillHabitId;
    }
    return activeHabits[0]?.id ?? null;
  }, [activeHabitFilter, quickPillHabitId, activeHabits]);

  const activeAccentHex = useMemo(() => {
    if (activeHabitFilter === 'all') return palette.emerald;
    return (
      activeHabits.find((h) => h.id === activeHabitFilter)?.colorHex ??
      palette.emerald
    );
  }, [activeHabitFilter, activeHabits, palette.emerald]);

  const cardWidth = Math.max(296, Math.min(screenWidth - 24, 520));
  const gridPadding = 16;
  const colGap = 4;
  const cellWidth = Math.max(
    MOTION_TOKENS.spacing.cellMinWidth,
    Math.floor((cardWidth - gridPadding * 2 - colGap * 6) / 7)
  );
  const cellHeight = Math.max(MOTION_TOKENS.spacing.cellMinHeight, 62);
  const sheetHeight = 84 + grid.weeks.length * (cellHeight + 6);

  const paperUniforms = useMemo(
    () => ({
      u_resolution: [cardWidth, sheetHeight],
      u_baseColor: hexToRgbTuple(palette.paper),
      u_seed: 7,
    }),
    [cardWidth, sheetHeight, palette.paper]
  );

  const handleCellTap = (cell: CalendarGridCell) => {
    if (cell.isFuture || !cell.isoDate) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setRecentCrossTarget(null);
    setSelectedCell((prev) => (prev?.isoDate === cell.isoDate ? null : cell));
  };

  const openSketchSheetForDate = (isoDate: string) => {
    const dayCell = grid.days.find((d) => d.isoDate === isoDate);
    const existingLog = logs.find(
      (l) =>
        l.deletedAt === null &&
        l.logDate === isoDate &&
        (targetHabitId ? l.habitId === targetHabitId : true)
    );
    setDraftNote(existingLog?.note ?? '');
    setDraftIntensity(existingLog?.urgeIntensity ?? 2);
    setDraftTrigger(existingLog?.triggerTag ?? dayCell?.topTriggerTag ?? null);
    setSketchCardDate(isoDate);
    setSelectedCell(null);
  };

  const handleQuickStamp = (status: LogStatus) => {
    if (!selectedCell?.isoDate || !targetHabitId) return;
    if (status === 'tick') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
      setRecentCrossTarget(null);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
      setRecentCrossTarget({
        habitId: targetHabitId,
        logDate: selectedCell.isoDate,
      });
    }
    onStampDay({
      habitId: targetHabitId,
      logDate: selectedCell.isoDate,
      status,
    });
    setSelectedCell(null);
  };

  const handleAssignQuickTrigger = (tag: TriggerTag) => {
    if (!recentCrossTarget) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onStampDay({
      habitId: recentCrossTarget.habitId,
      logDate: recentCrossTarget.logDate,
      status: 'cross',
      triggerTag: tag,
    });
    setRecentCrossTarget(null);
  };

  const winText =
    grid.summary.tickCount + grid.summary.crossCount === 0
      ? 'Ready to paint'
      : `${grid.summary.tickCount} Clear · ${grid.summary.winPercentage}% Win`;

  return (
    <View style={[styles.root, { backgroundColor: palette.paper }]}>
      {/* Top Gouache Paint Jars Filter Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.paintJarRow}
      >
        <Pressable
          onPress={() => onSelectHabitFilter('all')}
          style={[
            styles.paintJarPill,
            {
              backgroundColor:
                activeHabitFilter === 'all' ? palette.inkPrimary : palette.card,
              borderColor: palette.inkSecondary + '44',
            },
          ]}
        >
          <View
            style={[styles.jarSwatch, { backgroundColor: palette.gold }]}
          />
          <Text
            style={[
              styles.jarText,
              {
                color:
                  activeHabitFilter === 'all'
                    ? palette.card
                    : palette.inkPrimary,
              },
            ]}
          >
            All
          </Text>
        </Pressable>

        {activeHabits.map((habit) => {
          const isActive = activeHabitFilter === habit.id;
          return (
            <Pressable
              key={habit.id}
              onPress={() => onSelectHabitFilter(habit.id)}
              style={[
                styles.paintJarPill,
                {
                  backgroundColor: isActive ? habit.colorHex : palette.card,
                  borderColor: habit.colorHex,
                },
              ]}
            >
              <View
                style={[
                  styles.jarSwatch,
                  {
                    backgroundColor: isActive ? '#FFFDF8' : habit.colorHex,
                  },
                ]}
              />
              <Text
                style={[
                  styles.jarText,
                  { color: isActive ? '#FFFDF8' : palette.inkPrimary },
                ]}
              >
                {habit.title}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Month Banner & Stage Pill */}
      <View
        style={[
          styles.calendarCard,
          {
            width: cardWidth,
            backgroundColor: palette.card,
            borderColor: palette.inkSecondary + '28',
          },
        ]}
      >
        {/* Procedural SkSL Paper Grain Texture */}
        {PAPER_GRAIN_SKSL && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Canvas style={{ width: cardWidth, height: sheetHeight }}>
              <RoundedRect x={0} y={0} width={cardWidth} height={sheetHeight} r={18}>
                <Shader source={PAPER_GRAIN_SKSL} uniforms={paperUniforms} />
              </RoundedRect>
            </Canvas>
          </View>
        )}

        {/* 5-Stage Progressive Storybook Mural Border */}
        <ProgressiveMural
          stage={grid.summary.canvasStage}
          themeMode={themeMode}
          width={cardWidth}
          height={sheetHeight}
          crossCount={grid.summary.crossCount}
          accentColorHex={activeAccentHex}
        />

        <View style={styles.monthHeader}>
          <Pressable
            onPress={() => onChangeYearMonth(shiftYearMonth(yearMonth, -1))}
            accessibilityLabel="Previous month"
            style={[styles.navArrow, { backgroundColor: palette.parchment }]}
          >
            <Text style={[styles.navArrowText, { color: palette.inkPrimary }]}>
              ‹
            </Text>
          </Pressable>

          <View style={styles.monthCenter}>
            <Text style={[styles.monthTitle, { color: palette.inkPrimary }]}>
              {grid.monthTitle}
            </Text>
            <View style={styles.metricRow}>
              <Text style={[styles.metricPill, { color: palette.emerald }]}>
                {winText}
              </Text>
              <Text style={[styles.stagePill, { color: palette.inkSecondary }]}>
                · Stage {grid.summary.canvasStage}/4 ({grid.mural.title})
              </Text>
            </View>
          </View>

          <View style={styles.headerRightActions}>
            {onRequestShare && (
              <Pressable
                onPress={onRequestShare}
                accessibilityLabel="Open privacy-safe share poster"
                style={[styles.shareBtn, { backgroundColor: palette.parchment }]}
              >
                <Text style={[styles.shareBtnText, { color: palette.inkPrimary }]}>
                  Art
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => onChangeYearMonth(shiftYearMonth(yearMonth, 1))}
              accessibilityLabel="Next month"
              style={[styles.navArrow, { backgroundColor: palette.parchment }]}
            >
              <Text style={[styles.navArrowText, { color: palette.inkPrimary }]}>
                ›
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Weekday Headers */}
        <View style={[styles.weekdayRow, { paddingHorizontal: gridPadding }]}>
          {grid.weekdayLabels.map((label, idx) => (
            <View key={`${label}-${idx}`} style={{ width: cellWidth, alignItems: 'center' }}>
              <Text style={[styles.weekdayText, { color: palette.inkSecondary }]}>
                {label}
              </Text>
            </View>
          ))}
        </View>

        {/* 7-Column Calendar Weeks */}
        <View style={[styles.weeksWrap, { paddingHorizontal: gridPadding }]}>
          {grid.weeks.map((week, rowIdx) => (
            <View key={`week-${rowIdx}`} style={styles.weekRow}>
              {week.map((cell) => (
                <CalendarDayCell
                  key={cell.key}
                  cell={cell}
                  cellWidth={cellWidth}
                  cellHeight={cellHeight}
                  isSelected={
                    selectedCell !== null && selectedCell.isoDate === cell.isoDate
                  }
                  palette={palette}
                  onPress={handleCellTap}
                  onLongPress={(c) => {
                    if (!c.isFuture && c.isoDate) {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
                        () => {}
                      );
                      openSketchSheetForDate(c.isoDate);
                    }
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </View>

      {/* Floating 2-Brush Radial Quick-Stamp Pill */}
      {selectedCell && selectedCell.isoDate && (
        <View
          style={[
            styles.quickPillCard,
            {
              width: cardWidth,
              backgroundColor: palette.card,
              borderColor: palette.gold,
            },
          ]}
        >
          <View style={styles.quickPillHeader}>
            <Text style={[styles.quickPillDate, { color: palette.inkPrimary }]}>
              {selectedCell.isoDate}
            </Text>
            {activeHabitFilter === 'all' && activeHabits.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {activeHabits.map((h) => (
                  <Pressable
                    key={h.id}
                    onPress={() => setQuickPillHabitId(h.id)}
                    style={[
                      styles.miniHabitChip,
                      {
                        backgroundColor:
                          targetHabitId === h.id ? h.colorHex : palette.parchment,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color:
                          targetHabitId === h.id ? '#FFFDF8' : palette.inkPrimary,
                      }}
                    >
                      {h.title}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>

          <View style={styles.quickPillButtons}>
            <Pressable
              onPress={() => handleQuickStamp('tick')}
              style={[styles.brushBtn, { backgroundColor: palette.emerald }]}
            >
              <Text style={styles.brushBtnText}>✓ Painted</Text>
            </Pressable>
            <Pressable
              onPress={() => handleQuickStamp('cross')}
              style={[styles.brushBtn, { backgroundColor: palette.terracotta }]}
            >
              <Text style={styles.brushBtnText}>✗ Trigger</Text>
            </Pressable>
            <Pressable
              onPress={() => openSketchSheetForDate(selectedCell.isoDate!)}
              style={[styles.brushBtn, { backgroundColor: palette.parchment }]}
            >
              <Text style={[styles.brushBtnText, { color: palette.inkPrimary }]}>
                Note
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Non-blocking 1-tap trigger reflection chip bar after stamping Cross (✗) */}
      {recentCrossTarget && (
        <View
          style={[
            styles.triggerBar,
            {
              width: cardWidth,
              backgroundColor: palette.card,
              borderColor: palette.terracotta + '66',
            },
          ]}
        >
          <Text style={[styles.triggerPrompt, { color: palette.inkPrimary }]}>
            No judgment — map what sparked it:
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.triggerChipList}
          >
            {TRIGGER_CHIPS.map((chip) => (
              <Pressable
                key={chip.tag}
                onPress={() => handleAssignQuickTrigger(chip.tag)}
                style={[styles.triggerChip, { backgroundColor: palette.parchment }]}
              >
                <Text style={[styles.triggerChipText, { color: palette.inkPrimary }]}>
                  {chip.label}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setRecentCrossTarget(null)}
              style={styles.dismissTriggerBtn}
            >
              <Text style={{ color: palette.inkSecondary, fontSize: 12 }}>Skip</Text>
            </Pressable>
          </ScrollView>
        </View>
      )}

      {/* Long-Press Date Sketch Card Bottom Sheet */}
      <Modal
        visible={sketchCardDate !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSketchCardDate(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sketchSheet,
              {
                backgroundColor: palette.card,
                borderColor: palette.inkSecondary + '33',
              },
            ]}
          >
            <Text style={[styles.sheetTitle, { color: palette.inkPrimary }]}>
              Date Sketch Card · {sketchCardDate}
            </Text>

            {targetHabitId && (
              <View style={styles.sheetActionsRow}>
                <Pressable
                  onPress={() => {
                    if (!sketchCardDate) return;
                    onStampDay({
                      habitId: targetHabitId,
                      logDate: sketchCardDate,
                      status: 'tick',
                      urgeIntensity: draftIntensity,
                      triggerTag: draftTrigger,
                      note: draftNote.trim() || null,
                    });
                    setSketchCardDate(null);
                  }}
                  style={[styles.brushBtn, { backgroundColor: palette.emerald }]}
                >
                  <Text style={styles.brushBtnText}>Save ✓</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (!sketchCardDate) return;
                    onStampDay({
                      habitId: targetHabitId,
                      logDate: sketchCardDate,
                      status: 'cross',
                      urgeIntensity: draftIntensity,
                      triggerTag: draftTrigger,
                      note: draftNote.trim() || null,
                    });
                    setSketchCardDate(null);
                  }}
                  style={[styles.brushBtn, { backgroundColor: palette.terracotta }]}
                >
                  <Text style={styles.brushBtnText}>Save ✗</Text>
                </Pressable>
                {onClearDay && (
                  <Pressable
                    onPress={() => {
                      if (!sketchCardDate) return;
                      onClearDay(targetHabitId, sketchCardDate);
                      setSketchCardDate(null);
                    }}
                    style={[styles.brushBtn, { backgroundColor: palette.parchment }]}
                  >
                    <Text style={[styles.brushBtnText, { color: palette.inkPrimary }]}>
                      Clear
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            <Text style={[styles.sheetLabel, { color: palette.inkSecondary }]}>
              Urge Intensity ({draftIntensity}/5)
            </Text>
            <View style={styles.intensityRow}>
              {[1, 2, 3, 4, 5].map((level) => (
                <Pressable
                  key={level}
                  onPress={() => setDraftIntensity(level)}
                  style={[
                    styles.intensityDot,
                    {
                      backgroundColor:
                        level <= draftIntensity ? palette.gold : palette.parchment,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        level <= draftIntensity ? '#FFFDF8' : palette.inkSecondary,
                    }}
                  >
                    {level}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.sheetLabel, { color: palette.inkSecondary }]}>
              Trigger Tag
            </Text>
            <View style={styles.sheetTriggerWrap}>
              {TRIGGER_CHIPS.map((chip) => {
                const selected = draftTrigger === chip.tag;
                return (
                  <Pressable
                    key={chip.tag}
                    onPress={() =>
                      setDraftTrigger(selected ? null : chip.tag)
                    }
                    style={[
                      styles.triggerChip,
                      {
                        backgroundColor: selected
                          ? palette.shieldIndigo
                          : palette.parchment,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: selected ? '#FFFDF8' : palette.inkPrimary,
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: palette.inkSecondary }]}>
              Private Reflection Note (local only)
            </Text>
            <TextInput
              value={draftNote}
              onChangeText={(text) => setDraftNote(text.slice(0, 500))}
              placeholder="What happened around this moment?"
              placeholderTextColor={palette.inkSecondary + '88'}
              multiline
              style={[
                styles.noteInput,
                {
                  color: palette.inkPrimary,
                  backgroundColor: palette.parchment,
                },
              ]}
            />

            <Pressable
              onPress={() => setSketchCardDate(null)}
              style={styles.closeSheetBtn}
            >
              <Text style={{ color: palette.inkSecondary, fontWeight: '600' }}>
                Close
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  paintJarRow: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 8,
    flexDirection: 'row',
  },
  paintJarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  jarSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  jarText: {
    fontSize: 13,
    fontWeight: '600',
  },
  calendarCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    paddingBottom: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowText: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  monthCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  monthTitle: {
    fontSize: 19,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
  },
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 2,
    gap: 4,
  },
  metricPill: {
    fontSize: 12,
    fontWeight: '700',
  },
  stagePill: {
    fontSize: 12,
    fontWeight: '500',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shareBtn: {
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  weekdayText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  weeksWrap: {
    gap: 6,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCell: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    borderRadius: 12,
    paddingTop: 3,
    paddingBottom: 2,
  },
  dayNumeralZone: {
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  todayHaloCanvas: {
    position: 'absolute',
    width: 30,
    height: 26,
  },
  dayNumeral: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  stampWell: {
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cellMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  habitDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  notePip: {
    width: 5,
    height: 5,
    borderRadius: 1,
  },
  quickPillCard: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 12,
    gap: 8,
  },
  quickPillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickPillDate: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  miniHabitChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    marginRight: 6,
  },
  quickPillButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  brushBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brushBtnText: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
  },
  triggerBar: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  triggerPrompt: {
    fontSize: 12,
    fontWeight: '600',
  },
  triggerChipList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  triggerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  triggerChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dismissTriggerBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 27, 36, 0.55)',
    justifyContent: 'flex-end',
  },
  sketchSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  sheetActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sheetLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  intensityDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTriggerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  noteInput: {
    borderRadius: 12,
    padding: 10,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  closeSheetBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
});
