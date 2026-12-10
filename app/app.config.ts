import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Rewire Canvas',
  slug: 'rewire-canvas',
  scheme: 'rewire-canvas',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['ios', 'android'],
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.rewirecanvas.app',
    infoPlist: {
      NSMicrophoneUsageDescription:
        'Rewire Canvas records your private voice affirmations locally on your device for urge moments.',
      UIBackgroundModes: ['audio'],
    },
  },
  android: {
    package: 'com.rewirecanvas.app',
    allowBackup: false,
    permissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-sqlite',
      {
        useSQLCipher: true,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission:
          'Allow Rewire Canvas to record private voice affirmations stored locally on your device.',
        enableBackgroundPlayback: true,
      },
    ],
    'expo-secure-store',
    [
      '@react-native-google-signin/google-signin',
      {
        // Replace with actual reversed iOS OAuth client ID before EAS iOS builds
        iosUrlScheme: 'com.googleusercontent.apps.PLACEHOLDER_IOS_CLIENT_ID',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
