import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DAYLIGHT_PALETTE } from '../src/theme/tokens';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: DAYLIGHT_PALETTE.paper },
        }}
      />
    </>
  );
}
