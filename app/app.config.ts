import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = process.env.EXPO_PUBLIC_IOS_URL_SCHEME?.trim();
  const googleSignInPlugins: NonNullable<ExpoConfig['plugins']> =
    iosUrlScheme && iosUrlScheme.startsWith('com.googleusercontent.apps.')
      ? [['@react-native-google-signin/google-signin', { iosUrlScheme }]]
      : [];

  return {
    ...config,
    name: 'Rewire Canvas',
    slug: 'rewire-canvas',
    scheme: 'rewire-canvas',
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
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
      adaptiveIcon: {
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
        backgroundColor: '#F9F4EA',
      },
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
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 220,
          resizeMode: 'contain',
          backgroundColor: '#F9F4EA',
          dark: {
            image: './assets/splash-icon.png',
            backgroundColor: '#1C1B24',
          },
        },
      ],
      './plugins/withReleaseSigning.js',
      ...googleSignInPlugins,
    ],
    experiments: {
      typedRoutes: true,
    },
  };
};
