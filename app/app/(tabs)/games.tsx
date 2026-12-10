import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { MicroGamesHub } from '../../src/modules/games/MicroGamesHub.tsx';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function GamesTabScreen() {
  const { state, pendingGameId, setPendingGameId, completeMicroGame } =
    useApp();
  const palette = getThemePalette(state.themeMode);

  return (
    <View style={{ flex: 1, backgroundColor: palette.paper, paddingTop: 40 }}>
      <MicroGamesHub
        themeMode={state.themeMode}
        habitId={
          state.activeHabitFilter === 'all'
            ? state.habits[0]?.id ?? null
            : state.activeHabitFilter
        }
        initialGameId={pendingGameId}
        onSessionComplete={completeMicroGame}
        onExit={() => setPendingGameId(null)}
      />
    </View>
  );
}
