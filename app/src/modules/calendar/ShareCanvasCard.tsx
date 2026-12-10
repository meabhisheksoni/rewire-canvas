import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  LinearGradient,
  RoundedRect,
} from '@shopify/react-native-skia';
import { TYPOGRAPHY_TOKENS, getThemePalette } from '../../theme/tokens.ts';
import type { ShareCanvasSummary } from './calendarGrid.ts';

export interface ShareCanvasCardProps {
  summary: ShareCanvasSummary;
  includeHabitTitles?: boolean;
  onToggleIncludeHabitTitles?: (next: boolean) => void;
  onSharePoster?: (summary: ShareCanvasSummary) => void;
  onClose?: () => void;
}

/**
 * Privacy-safe monthly art poster card.
 * Hides sensitive habit titles and private reflection notes by default.
 */
export function ShareCanvasCard({
  summary,
  includeHabitTitles = !summary.isPrivacyMasked,
  onToggleIncludeHabitTitles,
  onSharePoster,
  onClose,
}: ShareCanvasCardProps) {
  const palette = getThemePalette(summary.themeMode);

  return (
    <View
      style={[
        styles.posterCard,
        {
          backgroundColor: palette.card,
          borderColor:
            summary.canvasStage === 4 ? palette.gold : palette.inkSecondary + '33',
          borderWidth: summary.canvasStage === 4 ? 2.5 : 1,
        },
      ]}
    >
      {/* Decorative watercolor wash header */}
      <View pointerEvents="none" style={styles.washBackdrop}>
        <Canvas style={styles.washCanvas}>
          <RoundedRect x={0} y={0} width={320} height={82} r={14}>
            <LinearGradient
              start={{ x: 0, y: 0 }}
              end={{ x: 320, y: 82 }}
              colors={[palette.gold + '44', palette.sage + '44', palette.lavender + '44']}
            />
            <BlurMask blur={12} style="normal" />
          </RoundedRect>
          <Circle cx={280} cy={28} r={16} color={palette.gold + '55'} />
        </Canvas>
      </View>

      <View style={styles.headerRow}>
        <View
          style={[
            styles.privacyBadge,
            {
              backgroundColor: includeHabitTitles
                ? palette.terracotta + '22'
                : palette.emerald + '22',
            },
          ]}
        >
          <Text
            style={[
              styles.privacyBadgeText,
              {
                color: includeHabitTitles ? palette.terracotta : palette.emerald,
              },
            ]}
          >
            {includeHabitTitles
              ? 'Track Title Visible'
              : 'Privacy Mask On · Names Hidden'}
          </Text>
        </View>

        {onClose && (
          <Pressable onPress={onClose} accessibilityLabel="Close share poster">
            <Text style={[styles.closeText, { color: palette.inkSecondary }]}>
              Done
            </Text>
          </Pressable>
        )}
      </View>

      <Text style={[styles.monthHeading, { color: palette.inkPrimary }]}>
        {summary.headline}
      </Text>
      <Text style={[styles.trackLabel, { color: palette.inkSecondary }]}>
        {summary.trackLabel}
      </Text>

      {/* Miniature Painted Canvas Matrix (no personal notes or dates exposed) */}
      <View
        style={[
          styles.miniGridBox,
          { backgroundColor: palette.paper, borderColor: palette.parchment },
        ]}
      >
        <View style={styles.dotsWrap}>
          {summary.dayDots.map((dot) => {
            const dotColor =
              dot.status === 'tick'
                ? palette.emerald
                : dot.status === 'cross'
                  ? palette.terracotta
                  : dot.status === 'mixed'
                    ? palette.gold
                    : palette.inkSecondary + '28';
            return (
              <View
                key={dot.day}
                style={[styles.miniDot, { backgroundColor: dotColor }]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.stageFooter}>
        <Text style={[styles.captionText, { color: palette.inkPrimary }]}>
          {summary.caption}
        </Text>
        <Text style={[styles.subtitleText, { color: palette.inkSecondary }]}>
          {summary.muralSubtitle}
        </Text>
        <Text style={[styles.signatureText, { color: palette.gold }]}>
          Painted with {summary.petName} · Rewire Canvas
        </Text>
      </View>

      <View style={styles.controlsRow}>
        {onToggleIncludeHabitTitles && (
          <Pressable
            onPress={() => onToggleIncludeHabitTitles(!includeHabitTitles)}
            style={[styles.toggleBtn, { backgroundColor: palette.parchment }]}
          >
            <Text style={[styles.toggleBtnText, { color: palette.inkPrimary }]}>
              {includeHabitTitles ? 'Mask Habit Names' : 'Show Habit Names'}
            </Text>
          </Pressable>
        )}

        {onSharePoster && (
          <Pressable
            onPress={() => onSharePoster(summary)}
            style={[styles.shareBtn, { backgroundColor: palette.emerald }]}
          >
            <Text style={styles.shareBtnText}>Share Art Poster</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  posterCard: {
    borderRadius: 20,
    padding: 18,
    overflow: 'hidden',
    gap: 10,
  },
  washBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 82,
    overflow: 'hidden',
  },
  washCanvas: {
    width: 320,
    height: 82,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  privacyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  privacyBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  monthHeading: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
    marginTop: 4,
  },
  trackLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  miniGridBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
  },
  dotsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  stageFooter: {
    gap: 3,
    marginTop: 4,
  },
  captionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  subtitleText: {
    fontSize: 12,
    lineHeight: 17,
  },
  signatureText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  shareBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
  },
});
