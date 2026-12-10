import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ShieldAlert } from 'lucide-react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/state/AppProvider.tsx';
import { SosUrgeShieldModal } from '../src/modules/sos/SosUrgeShieldModal.tsx';
import { getThemePalette } from '../src/theme/tokens.ts';

function RootShell() {
  const router = useRouter();
  const {
    state,
    sosVisible,
    openSos,
    closeSos,
    resolveSosSession,
    setPendingGameId,
  } = useApp();
  const palette = getThemePalette(state.themeMode);

  const activeHabitId =
    state.activeHabitFilter !== 'all'
      ? state.activeHabitFilter
      : state.habits[0]?.id ?? null;

  return (
    <View style={[styles.root, { backgroundColor: palette.paper }]}>
      <StatusBar style={state.themeMode === 'twilight' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.paper },
        }}
      />

      {state.onboardingCompleted ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open 1-Tap SOS Urge Shield"
          onPress={openSos}
          style={({ pressed }) => [
            styles.sosPill,
            {
              backgroundColor: palette.shieldIndigo,
              borderColor: palette.gold,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <ShieldAlert size={18} color="#FFFDF8" />
          <Text style={styles.sosLabel}>SOS Shield</Text>
        </Pressable>
      ) : null}

      <SosUrgeShieldModal
        visible={sosVisible}
        affirmations={state.affirmations}
        habitId={activeHabitId}
        companionName={state.companion.petName}
        onClose={closeSos}
        onResolve={resolveSosSession}
        onLaunchMicroGame={() => {
          closeSos();
          setPendingGameId('bubble_pop');
          router.push('/(tabs)/games');
        }}
        onLaunchSoundscape={() => {
          closeSos();
          router.push('/(tabs)/studio');
        }}
        onOpenVault={() => {
          closeSos();
          router.push('/(tabs)/affirmations');
        }}
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppProvider>
          <RootShell />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  sosPill: {
    position: 'absolute',
    right: 16,
    bottom: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  sosLabel: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
