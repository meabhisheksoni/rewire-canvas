import React from 'react';
import { Tabs } from 'expo-router';
import {
  CalendarHeart,
  Gamepad2,
  Headphones,
  HeartHandshake,
  ShieldCheck,
} from 'lucide-react-native';
import { useApp } from '../../src/state/AppProvider.tsx';
import { getThemePalette } from '../../src/theme/tokens.ts';

export default function TabsLayout() {
  const { state } = useApp();
  const palette = getThemePalette(state.themeMode);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.emerald,
        tabBarInactiveTintColor: palette.inkSecondary,
        tabBarStyle: {
          backgroundColor: palette.card,
          borderTopColor: palette.parchment,
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Canvas',
          tabBarIcon: ({ color, size }) => (
            <CalendarHeart size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="affirmations"
        options={{
          title: 'Affirmations',
          tabBarIcon: ({ color, size }) => (
            <HeartHandshake size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="studio"
        options={{
          title: 'Sounds',
          tabBarIcon: ({ color, size }) => (
            <Headphones size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="games"
        options={{
          title: 'Games',
          tabBarIcon: ({ color, size }) => (
            <Gamepad2 size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault',
          tabBarIcon: ({ color, size }) => (
            <ShieldCheck size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
