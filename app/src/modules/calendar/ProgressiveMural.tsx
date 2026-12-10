import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Path,
  RoundedRect,
  Skia,
} from '@shopify/react-native-skia';
import { getThemePalette, type ThemeMode } from '../../theme/tokens.ts';
import type { CanvasStage } from '../core/types.ts';

export interface ProgressiveMuralProps {
  stage: CanvasStage;
  themeMode: ThemeMode;
  width: number;
  height: number;
  crossCount?: number;
  accentColorHex?: string;
}

function makePathSafe(svg: string) {
  try {
    return Skia.Path.MakeFromSVGString(svg);
  } catch {
    return null;
  }
}

/**
 * 5-stage evolving storybook border illustration rendered in Skia.
 * Anti-shame invariant: stamping cross (✗) NEVER downgrades or erases any
 * already-unlocked stage layer; instead, crossCount > 0 adds a warm cozy ember spark.
 */
export function ProgressiveMural({
  stage,
  themeMode,
  width,
  height,
  crossCount = 0,
  accentColorHex,
}: ProgressiveMuralProps) {
  const palette = getThemePalette(themeMode);
  const w = Math.max(120, width);
  const h = Math.max(120, height);
  const accent = accentColorHex ?? palette.emerald;

  const paths = useMemo(() => {
    const hillBack = makePathSafe(
      `M 0 ${h - 18} Q ${w * 0.25} ${h - 46}, ${w * 0.52} ${h - 22} T ${w} ${h - 26} L ${w} ${h} L 0 ${h} Z`
    );
    const hillFront = makePathSafe(
      `M 0 ${h - 10} Q ${w * 0.35} ${h - 28}, ${w * 0.68} ${h - 12} T ${w} ${h - 14} L ${w} ${h} L 0 ${h} Z`
    );
    const leftBranch = makePathSafe(
      `M 8 ${h * 0.55} Q 22 ${h * 0.44}, 14 ${h * 0.3} M 14 ${h * 0.42} Q 28 ${h * 0.38}, 24 ${h * 0.28}`
    );
    const rightBranch = makePathSafe(
      `M ${w - 8} ${h * 0.62} Q ${w - 24} ${h * 0.5}, ${w - 14} ${h * 0.34} M ${w - 15} ${h * 0.48} Q ${w - 29} ${h * 0.44}, ${w - 24} ${h * 0.33}`
    );
    const potOutline = makePathSafe(
      `M 14 ${h - 28} L 30 ${h - 28} L 27 ${h - 14} L 17 ${h - 14} Z`
    );
    const sunbeam1 = makePathSafe(
      `M ${w * 0.72} 0 L ${w * 0.92} 0 L ${w * 0.66} ${h * 0.36} L ${w * 0.52} ${h * 0.36} Z`
    );
    const butterfly = makePathSafe(
      `M ${w - 34} 42 C ${w - 42} 34, ${w - 42} 48, ${w - 34} 44 C ${w - 26} 48, ${w - 26} 34, ${w - 34} 42`
    );
    const emberFlame = makePathSafe(
      `M 24 ${h - 18} C 20 ${h - 24}, 25 ${h - 32}, 28 ${h - 36} C 32 ${h - 31}, 35 ${h - 23}, 30 ${h - 18} Z`
    );

    return {
      hillBack,
      hillFront,
      leftBranch,
      rightBranch,
      potOutline,
      sunbeam1,
      butterfly,
      emberFlame,
    };
  }, [w, h]);

  const pencilOpacity = themeMode === 'twilight' ? 0.35 : 0.25;
  const washOpacity = themeMode === 'twilight' ? 0.22 : 0.32;

  return (
    <View
      pointerEvents="none"
      style={[styles.container, { width: w, height: h }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Canvas style={{ width: w, height: h }}>
        {/* Stage 1+: Morning sky & sage meadow watercolor washes */}
        {stage >= 1 && (
          <Group opacity={washOpacity}>
            <RoundedRect x={4} y={4} width={w - 8} height={68} r={14}>
              <LinearGradient
                start={{ x: 0, y: 0 }}
                end={{ x: w, y: 68 }}
                colors={[palette.gold, palette.sage, palette.lavender]}
              />
              <BlurMask blur={14} style="normal" />
            </RoundedRect>

            {paths.hillBack && (
              <Path path={paths.hillBack} color={palette.sage}>
                <BlurMask blur={6} style="normal" />
              </Path>
            )}
            {paths.hillFront && (
              <Path path={paths.hillFront} color={accent} opacity={0.45}>
                <BlurMask blur={4} style="normal" />
              </Path>
            )}
          </Group>
        )}

        {/* Stage 0+: Pencil under-drawing hills, easel corners, potted outline */}
        <Group opacity={pencilOpacity}>
          <RoundedRect
            x={6}
            y={6}
            width={w - 12}
            height={h - 12}
            r={16}
            style="stroke"
            strokeWidth={1.2}
            color={palette.inkSecondary}
          />
          {paths.hillBack && (
            <Path
              path={paths.hillBack}
              style="stroke"
              strokeWidth={1.2}
              color={palette.inkSecondary}
            />
          )}
          {paths.potOutline && (
            <Path
              path={paths.potOutline}
              style="stroke"
              strokeWidth={1.3}
              color={palette.inkSecondary}
            />
          )}
        </Group>

        {/* Stage 2+: Gouache botanicals & warm hanging lanterns */}
        {stage >= 2 && (
          <Group>
            {paths.leftBranch && (
              <Path
                path={paths.leftBranch}
                style="stroke"
                strokeWidth={2.6}
                strokeCap="round"
                color={palette.emerald}
                opacity={0.75}
              />
            )}
            {paths.rightBranch && (
              <Path
                path={paths.rightBranch}
                style="stroke"
                strokeWidth={2.6}
                strokeCap="round"
                color={palette.sage}
                opacity={0.75}
              />
            )}
            <Circle cx={18} cy={h * 0.29} r={5} color={palette.emerald} opacity={0.65} />
            <Circle cx={26} cy={h * 0.27} r={4} color={palette.sage} opacity={0.75} />
            <Circle cx={w - 16} cy={h * 0.33} r={5} color={palette.emerald} opacity={0.65} />
            <Circle cx={w - 25} cy={h * 0.31} r={4} color={palette.gold} opacity={0.7} />

            {/* Top corner warm lanterns */}
            <Circle cx={22} cy={22} r={8} color={palette.gold} opacity={0.28}>
              <BlurMask blur={6} style="normal" />
            </Circle>
            <Circle cx={22} cy={22} r={4} color={palette.gold} opacity={0.85} />
            <Circle cx={w - 22} cy={22} r={8} color={palette.gold} opacity={0.28}>
              <BlurMask blur={6} style="normal" />
            </Circle>
            <Circle cx={w - 22} cy={22} r={4} color={palette.gold} opacity={0.85} />
          </Group>
        )}

        {/* Stage 3+: Sunbeams, butterfly & gold sparkles */}
        {stage >= 3 && (
          <Group>
            {paths.sunbeam1 && (
              <Path path={paths.sunbeam1} color={palette.gold} opacity={0.12}>
                <BlurMask blur={10} style="normal" />
              </Path>
            )}
            {paths.butterfly && (
              <Path path={paths.butterfly} color={palette.lavender} opacity={0.85} />
            )}
            <Circle cx={w * 0.18} cy={26} r={2.5} color={palette.gold} opacity={0.9} />
            <Circle cx={w * 0.82} cy={h - 24} r={2.8} color={palette.gold} opacity={0.85} />
            <Circle cx={w * 0.5} cy={14} r={2.2} color={palette.gold} opacity={0.8} />
          </Group>
        )}

        {/* Stage 4: Masterpiece gold-leaf double frame */}
        {stage >= 4 && (
          <Group>
            <RoundedRect
              x={3}
              y={3}
              width={w - 6}
              height={h - 6}
              r={18}
              style="stroke"
              strokeWidth={2.5}
              color={palette.gold}
              opacity={0.9}
            />
            <RoundedRect
              x={8}
              y={8}
              width={w - 16}
              height={h - 16}
              r={14}
              style="stroke"
              strokeWidth={1}
              color={palette.gold}
              opacity={0.55}
            />
          </Group>
        )}

        {/* Non-destructive campfire spark when cross logs exist */}
        {crossCount > 0 && paths.emberFlame && (
          <Group>
            <Circle cx={27} cy={h - 24} r={9} color={palette.terracotta} opacity={0.22}>
              <BlurMask blur={6} style="normal" />
            </Circle>
            <Path path={paths.emberFlame} color={palette.terracotta} opacity={0.85} />
          </Group>
        )}
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
