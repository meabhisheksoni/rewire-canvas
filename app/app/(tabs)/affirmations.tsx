import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { AffirmationsVault } from '../../src/modules/affirmations/AffirmationsVault.tsx';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function AffirmationsTabScreen() {
  const { state, saveAffirmation, deleteAffirmation } = useApp();
  const palette = getThemePalette(state.themeMode);

  return (
    <View style={{ flex: 1, backgroundColor: palette.paper, paddingTop: 40 }}>
      <AffirmationsVault
        affirmations={state.affirmations}
        habits={state.habits}
        activeHabitId={
          state.activeHabitFilter === 'all' ? null : state.activeHabitFilter
        }
        themeMode={state.themeMode}
        onSaveAffirmation={saveAffirmation}
        onDeleteAffirmation={deleteAffirmation}
      />
    </View>
  );
}
