import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Moon, Share2, Sun } from 'lucide-react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { CanvasCalendar } from '../../src/modules/calendar/CanvasCalendar.tsx';
import { ShareCanvasCard } from '../../src/modules/calendar/ShareCanvasCard.tsx';
import { PipCompanion } from '../../src/modules/companion/PipCompanion.tsx';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function CanvasHomeScreen() {
  const {
    state,
    stampDay,
    clearDay,
    setHabitFilter,
    setYearMonth,
    toggleTheme,
  } = useApp();
  const [shareOpen, setShareOpen] = useState(false);
  const [includeHabitTitles, setIncludeHabitTitles] = useState(false);

  const palette = getThemePalette(state.themeMode);
  const activeHabit = state.habits.find((h) => h.id === state.activeHabitFilter);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.paper }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.kicker, { color: palette.inkSecondary }]}>
            LOCAL-FIRST STUDIO
          </Text>
          <Text style={[styles.title, { color: palette.inkPrimary }]}>
            Rewire Canvas
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share monthly art card"
            onPress={() => setShareOpen(true)}
            style={[styles.iconBtn, { backgroundColor: palette.card }]}
          >
            <Share2 size={18} color={palette.inkPrimary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle Daylight or Twilight theme"
            onPress={toggleTheme}
            style={[styles.iconBtn, { backgroundColor: palette.card }]}
          >
            {state.themeMode === 'twilight' ? (
              <Sun size={18} color={palette.gold} />
            ) : (
              <Moon size={18} color={palette.shieldIndigo} />
            )}
          </Pressable>
        </View>
      </View>

      <CanvasCalendar
        yearMonth={state.yearMonth}
        todayIso={state.todayIso}
        habits={state.habits}
        logs={state.monthLogs}
        activeHabitFilter={state.activeHabitFilter}
        themeMode={state.themeMode}
        onChangeYearMonth={setYearMonth}
        onSelectHabitFilter={setHabitFilter}
        onStampDay={stampDay}
        onClearDay={clearDay}
        onRequestShare={() => setShareOpen(true)}
      />

      <View style={styles.companionWrap}>
        <PipCompanion
          moodState={state.companion.moodState}
          petName={state.companion.petName}
          pigmentDrops={state.companion.xp}
          activeHabitColorHex={activeHabit?.colorHex ?? palette.emerald}
          themeMode={state.themeMode}
          affirmations={state.affirmations}
          welcome={state.welcome}
        />
      </View>

      <Modal
        visible={shareOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setShareOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ShareCanvasCard
            summary={state.shareSummary}
            includeHabitTitles={includeHabitTitles}
            onToggleIncludeHabitTitles={setIncludeHabitTitles}
            onClose={() => setShareOpen(false)}
          />
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingTop: 48,
    paddingBottom: 120,
    paddingHorizontal: 16,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  companionWrap: {
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 17, 24, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
});
