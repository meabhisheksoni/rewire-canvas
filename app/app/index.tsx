import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useApp } from '../src/state/AppProvider.tsx';
import { OnboardingScreen } from '../src/modules/onboarding/OnboardingScreen.tsx';
import { getThemePalette } from '../src/theme/tokens.ts';

export default function EntryScreen() {
  const { state, completeOnboarding } = useApp();
  const palette = getThemePalette(state.themeMode);

  if (!state.initialized) {
    return (
      <View style={[styles.loading, { backgroundColor: palette.paper }]}>
        <ActivityIndicator size="large" color={palette.emerald} />
        <Text style={[styles.loadingText, { color: palette.inkSecondary }]}>
          Preparing your sketchbook studio...
        </Text>
      </View>
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <OnboardingScreen
        themeMode={state.themeMode}
        onComplete={completeOnboarding}
      />
    );
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '500',
  },
});
