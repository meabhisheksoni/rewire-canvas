import React from 'react';
import { View } from 'react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { SoundStudio } from '../../src/modules/audio/SoundStudio.tsx';
import { resolveBundledAudioAsset } from '../../src/modules/audio/assetMap.ts';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function SoundStudioTabScreen() {
  const { state, setPipMood } = useApp();
  const palette = getThemePalette(state.themeMode);

  return (
    <View style={{ flex: 1, backgroundColor: palette.paper, paddingTop: 40 }}>
      <SoundStudio
        themeMode={state.themeMode}
        affirmations={state.affirmations}
        resolveAudioAsset={resolveBundledAudioAsset}
        onPipMoodChange={setPipMood}
      />
    </View>
  );
}
