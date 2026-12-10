import { StyleSheet, Text, View } from 'react-native';
import { DAYLIGHT_PALETTE } from '../src/theme/tokens';

export default function CanvasHomePlaceholder() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Rewire Canvas</Text>
      <Text style={styles.subtitle}>
        Local-first painterly habit studio — M1 Core Engine Ready
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DAYLIGHT_PALETTE.paper,
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: DAYLIGHT_PALETTE.inkPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: DAYLIGHT_PALETTE.inkSecondary,
    textAlign: 'center',
  },
});
