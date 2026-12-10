import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Oval,
  Path,
  RoundedRect,
  Skia,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  MOTION_TOKENS,
  TYPOGRAPHY_TOKENS,
  getThemePalette,
  type ThemeMode,
} from '../../theme/tokens.ts';
import type { Affirmation, CompanionMood } from '../core/types.ts';
import {
  buildPipDialogue,
  type AbsenceWelcomeResult,
  type StudioLoadout,
} from './companionEngine.ts';

export interface PipCompanionProps {
  moodState: CompanionMood;
  petName?: string;
  pigmentDrops: number;
  activeHabitColorHex?: string;
  themeMode: ThemeMode;
  loadout?: Partial<StudioLoadout>;
  affirmations?: readonly Affirmation[];
  welcome?: AbsenceWelcomeResult | null;
  size?: number;
  onPressPip?: () => void;
}

function makePathSafe(svg: string) {
  try {
    return Skia.Path.MakeFromSVGString(svg);
  } catch {
    return null;
  }
}

/**
 * Skia-rendered Cartoon Brush-Fox ("Pip") with 5 emotional states:
 * calm | cheering | comforting | shielding | sleeping.
 * Works 100% natively via Skia + Reanimated with zero external .riv binary assets.
 */
export function PipCompanion({
  moodState,
  petName = 'Pip',
  pigmentDrops,
  activeHabitColorHex,
  themeMode,
  loadout,
  affirmations,
  welcome,
  size = 112,
  onPressPip,
}: PipCompanionProps) {
  const palette = getThemePalette(themeMode);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [tapCount, setTapCount] = useState(0);

  const bobY = useSharedValue(0);
  const tailSwingDeg = useSharedValue(0);
  const shieldPulse = useSharedValue(0.32);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      bobY.value = 0;
      tailSwingDeg.value = 0;
      shieldPulse.value = 0.35;
      return;
    }

    if (moodState === 'cheering') {
      bobY.value = withRepeat(
        withSequence(
          withSpring(-8, MOTION_TOKENS.paperSpring),
          withSpring(0, MOTION_TOKENS.paperSpring)
        ),
        3,
        false
      );
      tailSwingDeg.value = withRepeat(
        withSequence(
          withTiming(10, { duration: 220 }),
          withTiming(-8, { duration: 220 })
        ),
        4,
        true
      );
    } else if (moodState === 'shielding') {
      bobY.value = withRepeat(
        withSequence(
          withTiming(-3, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
          withTiming(2, { duration: 6000, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
      shieldPulse.value = withRepeat(
        withSequence(
          withTiming(0.5, { duration: 4000 }),
          withTiming(0.24, { duration: 6000 })
        ),
        -1,
        true
      );
    } else if (moodState === 'sleeping') {
      bobY.value = withRepeat(
        withSequence(
          withTiming(-1.5, { duration: 1800 }),
          withTiming(1.5, { duration: 1800 })
        ),
        -1,
        true
      );
      tailSwingDeg.value = 0;
    } else {
      bobY.value = withRepeat(
        withSequence(
          withTiming(-2, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
      tailSwingDeg.value = withRepeat(
        withSequence(
          withTiming(5, { duration: 1400 }),
          withTiming(-4, { duration: 1400 })
        ),
        -1,
        true
      );
    }
  }, [moodState, reduceMotion, bobY, tailSwingDeg, shieldPulse]);

  const bodyTransform = useDerivedValue(() => [{ translateY: bobY.value }]);
  const tailTransform = useDerivedValue(() => [
    { rotate: (tailSwingDeg.value * Math.PI) / 180 },
  ]);

  const brushTipColor =
    activeHabitColorHex ??
    (loadout?.brushId === 'brush_gold_leaf'
      ? palette.gold
      : loadout?.brushId === 'brush_starlight'
        ? palette.lavender
        : palette.emerald);

  const inkStroke = themeMode === 'twilight' ? '#F2ECE1' : '#2B2836';
  const furRusset = '#D97B48';
  const furCream = '#FBF5EA';
  const earInner = '#F2C19E';
  const apronColor = palette.sage;

  const paths = useMemo(
    () => ({
      leftEar: makePathSafe('M 38 40 L 31 18 L 50 32 Z'),
      rightEar: makePathSafe('M 74 32 L 93 18 L 86 40 Z'),
      tailBase: makePathSafe(
        'M 78 86 C 98 86, 108 68, 100 50 C 93 48, 84 62, 74 78 Z'
      ),
      tailTip: makePathSafe(
        'M 94 56 C 102 48, 107 42, 103 34 C 96 38, 90 46, 90 54 Z'
      ),
      umbrellaDome: makePathSafe('M 14 40 Q 62 4, 110 40 Z'),
      umbrellaHandle: makePathSafe('M 62 39 L 62 72 Q 62 77, 56 76'),
      quilt: makePathSafe(
        'M 26 78 Q 62 66, 98 78 L 100 104 Q 62 110, 24 104 Z'
      ),
      smile: makePathSafe('M 56 58 Q 62 63, 68 58'),
      beret: makePathSafe('M 36 28 Q 52 14, 72 24 Q 56 32, 36 28 Z'),
      scarf: makePathSafe('M 42 68 Q 62 75, 82 68 L 79 78 Q 62 84, 45 78 Z'),
    }),
    []
  );

  const dialogue = useMemo(
    () =>
      buildPipDialogue({
        moodState,
        petName,
        affirmations,
        welcome,
        seedIndex: tapCount,
      }),
    [moodState, petName, affirmations, welcome, tapCount]
  );

  const scale = size / 120;

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setTapCount((c) => c + 1);
    onPressPip?.();
  };

  return (
    <View style={styles.wrapper}>
      {/* Speech Bubble */}
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: palette.card,
            borderColor:
              moodState === 'shielding'
                ? palette.shieldIndigo
                : palette.inkSecondary + '44',
          },
        ]}
      >
        <View style={styles.bubbleMeta}>
          <Text style={[styles.speakerName, { color: palette.inkPrimary }]}>
            {dialogue.speaker}
          </Text>
          <View
            style={[styles.dropsPill, { backgroundColor: palette.parchment }]}
          >
            <Text style={[styles.dropsText, { color: palette.gold }]}>
              ● {pigmentDrops} Drops
            </Text>
          </View>
        </View>
        <Text style={[styles.bubbleText, { color: palette.inkSecondary }]}>
          {dialogue.text}
        </Text>
      </View>

      {/* Skia Brush-Fox Character */}
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`${petName} the brush fox, mood ${moodState}. Tap for encouragement.`}
        style={[styles.characterTap, { width: size, height: size }]}
      >
        <Canvas style={{ width: size, height: size }}>
          <Group transform={[{ scale }]}>
            {/* Shielding translucent watercolor umbrella & aura */}
            {moodState === 'shielding' && paths.umbrellaDome && (
              <Group>
                <Circle
                  cx={62}
                  cy={56}
                  r={48}
                  color={palette.shieldIndigo}
                  opacity={shieldPulse}
                >
                  <BlurMask blur={12} style="normal" />
                </Circle>
                <Path
                  path={paths.umbrellaDome}
                  color={palette.shieldIndigo}
                  opacity={0.78}
                />
                <Path
                  path={paths.umbrellaDome}
                  style="stroke"
                  strokeWidth={2}
                  color={inkStroke}
                />
                {paths.umbrellaHandle && (
                  <Path
                    path={paths.umbrellaHandle}
                    style="stroke"
                    strokeWidth={2.4}
                    strokeCap="round"
                    color={inkStroke}
                  />
                )}
              </Group>
            )}

            <Group transform={bodyTransform}>
              {/* Paintbrush Tail */}
              <Group
                transform={tailTransform}
                origin={{ x: 78, y: 82 }}
              >
                {paths.tailBase && (
                  <Group>
                    <Path path={paths.tailBase} color={furRusset} />
                    <Path
                      path={paths.tailBase}
                      style="stroke"
                      strokeWidth={2}
                      color={inkStroke}
                    />
                  </Group>
                )}
                {paths.tailTip && (
                  <Group>
                    <Path path={paths.tailTip} color={brushTipColor} />
                    <Path
                      path={paths.tailTip}
                      style="stroke"
                      strokeWidth={1.8}
                      color={inkStroke}
                    />
                  </Group>
                )}
              </Group>

              {/* Torso & Paint-Splattered Studio Apron */}
              <Oval x={38} y={64} width={48} height={42} color={furRusset} />
              <Oval
                x={38}
                y={64}
                width={48}
                height={42}
                style="stroke"
                strokeWidth={2}
                color={inkStroke}
              />
              <RoundedRect
                x={46}
                y={72}
                width={32}
                height={30}
                r={8}
                color={apronColor}
              />
              <Circle cx={55} cy={86} r={3} color={palette.gold} />
              <Circle cx={68} cy={92} r={2.5} color={palette.terracotta} />

              {/* Cozy Scarf accessory */}
              {loadout?.accessoryId === 'acc_scarf' && paths.scarf && (
                <Path path={paths.scarf} color={palette.emerald} />
              )}

              {/* Fox Ears */}
              {paths.leftEar && (
                <Group>
                  <Path path={paths.leftEar} color={furRusset} />
                  <Path
                    path={paths.leftEar}
                    style="stroke"
                    strokeWidth={2}
                    color={inkStroke}
                  />
                </Group>
              )}
              {paths.rightEar && (
                <Group>
                  <Path path={paths.rightEar} color={furRusset} />
                  <Path
                    path={paths.rightEar}
                    style="stroke"
                    strokeWidth={2}
                    color={inkStroke}
                  />
                </Group>
              )}

              {/* Fox Head & Cream Cheeks */}
              <Oval x={34} y={28} width={56} height={44} color={furRusset} />
              <Oval
                x={34}
                y={28}
                width={56}
                height={44}
                style="stroke"
                strokeWidth={2}
                color={inkStroke}
              />
              <Oval x={42} y={48} width={40} height={22} color={furCream} />
              <Circle cx={44} cy={32} r={4} color={earInner} opacity={0.5} />

              {/* Beret accessory */}
              {loadout?.accessoryId === 'acc_beret' && paths.beret && (
                <Group>
                  <Path path={paths.beret} color={palette.terracotta} />
                  <Path
                    path={paths.beret}
                    style="stroke"
                    strokeWidth={1.6}
                    color={inkStroke}
                  />
                </Group>
              )}

              {/* Expressive Eyes */}
              {moodState === 'sleeping' ? (
                <Group>
                  <RoundedRect x={46} y={45} width={8} height={2.5} r={1} color={inkStroke} />
                  <RoundedRect x={70} y={45} width={8} height={2.5} r={1} color={inkStroke} />
                </Group>
              ) : moodState === 'cheering' ? (
                <Group>
                  <Circle cx={50} cy={44} r={3.5} color={inkStroke} />
                  <Circle cx={74} cy={44} r={3.5} color={inkStroke} />
                  <Circle cx={49} cy={42.5} r={1.2} color="#FFFFFF" />
                  <Circle cx={73} cy={42.5} r={1.2} color="#FFFFFF" />
                </Group>
              ) : (
                <Group>
                  <Circle cx={50} cy={45} r={3.2} color={inkStroke} />
                  <Circle cx={74} cy={45} r={3.2} color={inkStroke} />
                  <Circle cx={49} cy={43.8} r={1} color="#FFFFFF" />
                  <Circle cx={73} cy={43.8} r={1} color="#FFFFFF" />
                </Group>
              )}

              {/* Vintage Round Glasses accessory */}
              {loadout?.accessoryId === 'acc_glasses' && (
                <Group>
                  <Circle
                    cx={50}
                    cy={45}
                    r={7}
                    style="stroke"
                    strokeWidth={1.6}
                    color={palette.gold}
                  />
                  <Circle
                    cx={74}
                    cy={45}
                    r={7}
                    style="stroke"
                    strokeWidth={1.6}
                    color={palette.gold}
                  />
                  <RoundedRect x={57} y={44} width={10} height={1.6} r={0.8} color={palette.gold} />
                </Group>
              )}

              {/* Cute nose & smile */}
              <Circle cx={62} cy={53} r={3} color={inkStroke} />
              {paths.smile && (
                <Path
                  path={paths.smile}
                  style="stroke"
                  strokeWidth={1.8}
                  strokeCap="round"
                  color={inkStroke}
                />
              )}

              {/* Comforting state: Warm Tea Mug */}
              {moodState === 'comforting' && (
                <Group>
                  <RoundedRect
                    x={22}
                    y={78}
                    width={18}
                    height={16}
                    r={4}
                    color={furCream}
                  />
                  <RoundedRect
                    x={22}
                    y={78}
                    width={18}
                    height={16}
                    r={4}
                    style="stroke"
                    strokeWidth={1.6}
                    color={inkStroke}
                  />
                  <Circle cx={31} cy={72} r={2.5} color={palette.inkSecondary} opacity={0.45} />
                </Group>
              )}

              {/* Cheering state: Gold gouache sparkles */}
              {moodState === 'cheering' && (
                <Group>
                  <Circle cx={22} cy={26} r={3.2} color={palette.gold} />
                  <Circle cx={102} cy={22} r={3.6} color={palette.gold} />
                  <Circle cx={18} cy={60} r={2.4} color={palette.emerald} />
                </Group>
              )}

              {/* Sleeping state: Patchwork quilt & cozy Zzz */}
              {moodState === 'sleeping' && paths.quilt && (
                <Group>
                  <Path path={paths.quilt} color={palette.lavender} opacity={0.92} />
                  <Path
                    path={paths.quilt}
                    style="stroke"
                    strokeWidth={1.8}
                    color={inkStroke}
                  />
                  <Circle cx={96} cy={24} r={2.5} color={palette.lavender} opacity={0.85} />
                  <Circle cx={104} cy={16} r={3.2} color={palette.gold} opacity={0.75} />
                </Group>
              )}
            </Group>
          </Group>
        </Canvas>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  bubble: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  bubbleMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  speakerName: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
  },
  dropsPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  dropsText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 18,
  },
  characterTap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
