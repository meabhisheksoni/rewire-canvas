import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Moon,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  Mic,
} from 'lucide-react-native';

import {
  getThemePalette,
  MOTION_TOKENS,
  TYPOGRAPHY_TOKENS,
  type ThemeMode,
} from '../../theme/tokens.ts';
import type { Affirmation, CompanionMood } from '../core/types.ts';
import {
  InMemoryAudioBackend,
  SoundStudioEngine,
  clamp01,
  createExpoAudioBackend,
  formatCountdownMMSS,
  type AudioBackend,
  type SoundStudioSnapshot,
} from './audioEngine.ts';
import {
  AFFIRMATION_INTERVAL_PRESETS,
  SLEEP_TIMER_PRESETS,
  getPresetsForMode,
  getStemById,
  type AudioMixLayer,
  type FadeOutTimerMinutes,
  type SoundPreset,
  type SoundStudioMode,
} from './soundCatalog.ts';

export interface SoundStudioProps {
  themeMode?: ThemeMode;
  affirmations?: readonly Affirmation[];
  initialMode?: SoundStudioMode;
  backend?: AudioBackend;
  resolveAudioAsset?: (assetPathOrUri: string) => string | number;
  affirmationAudioBaseUri?: string;
  onPipMoodChange?: (mood: CompanionMood) => void;
  onSavePreset?: (preset: SoundPreset) => void;
}

const MODE_TABS: readonly {
  id: SoundStudioMode;
  label: string;
  hint: string;
}[] = [
  { id: 'affirmation', label: 'Affirmations', hint: 'Voice + Felt Pad' },
  { id: 'magical', label: 'Magical', hint: 'Chimes + Focus' },
  { id: 'sleep', label: 'Sleep', hint: 'Soundscapes + Fade' },
] as const;

interface PigmentVolumeSliderProps {
  layer: AudioMixLayer;
  accentHex: string;
  palette: ReturnType<typeof getThemePalette>;
  onChangeVolume: (stemId: string, volume: number) => void;
  onToggleMute: (stemId: string) => void;
}

function PigmentVolumeSlider({
  layer,
  accentHex,
  palette,
  onChangeVolume,
  onToggleMute,
}: PigmentVolumeSliderProps) {
  const stem = getStemById(layer.stemId);
  const trackWidthRef = useRef(220);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) trackWidthRef.current = w;
  };

  const applyTouchX = (locationX: number) => {
    const ratio = clamp01(locationX / Math.max(1, trackWidthRef.current));
    onChangeVolume(layer.stemId, Math.round(ratio * 20) / 20);
  };

  const pct = Math.round(layer.volume * 100);
  const fillColor = layer.enabled ? accentHex : palette.inkSecondary;

  return (
    <View
      style={[
        styles.layerCard,
        {
          backgroundColor: palette.card,
          borderColor: palette.parchment,
        },
      ]}
    >
      <View style={styles.layerHeader}>
        <View style={styles.layerTitleRow}>
          <View style={[styles.pigmentSwatch, { backgroundColor: accentHex }]} />
          <View style={styles.layerTextWrap}>
            <Text style={[styles.layerTitle, { color: palette.inkPrimary }]}>
              {stem?.title ?? layer.stemId}
            </Text>
            {stem?.subtitle ? (
              <Text
                style={[styles.layerSubtitle, { color: palette.inkSecondary }]}
                numberOfLines={1}
              >
                {stem.subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.layerControlsRight}>
          <Text
            style={[
              styles.volumePctText,
              {
                color: layer.enabled ? palette.inkPrimary : palette.inkSecondary,
                fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
              },
            ]}
          >
            {layer.enabled ? `${pct}%` : 'Muted'}
          </Text>
          <Pressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onToggleMute(layer.stemId);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              layer.enabled
                ? `Mute ${stem?.title ?? layer.stemId}`
                : `Unmute ${stem?.title ?? layer.stemId}`
            }
            style={[
              styles.muteBtn,
              {
                backgroundColor: layer.enabled
                  ? palette.parchment
                  : `${palette.terracotta}22`,
              },
            ]}
          >
            {layer.enabled ? (
              <Volume2 size={16} color={palette.inkPrimary} />
            ) : (
              <VolumeX size={16} color={palette.terracotta} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Tactile pigment slider track */}
      <View
        onLayout={handleTrackLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => applyTouchX(e.nativeEvent.locationX)}
        onResponderMove={(e) => applyTouchX(e.nativeEvent.locationX)}
        accessibilityRole="adjustable"
        accessibilityLabel={`${stem?.title ?? layer.stemId} volume`}
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={[
          styles.sliderTrack,
          { backgroundColor: palette.parchment },
        ]}
      >
        <View
          style={[
            styles.sliderFill,
            {
              width: `${pct}%`,
              backgroundColor: fillColor,
              opacity: layer.enabled ? 0.85 : 0.3,
            },
          ]}
        />
        <View
          style={[
            styles.sliderThumb,
            {
              left: `${Math.min(94, Math.max(0, pct - 3))}%`,
              backgroundColor: palette.card,
              borderColor: fillColor,
            },
          ]}
        />
      </View>

      {/* Quick stepped pigment dots for effortless one-tap levels */}
      <View style={styles.stepRow}>
        {[0.25, 0.5, 0.75, 1.0].map((step) => {
          const isNear = Math.abs(layer.volume - step) < 0.08 && layer.enabled;
          return (
            <Pressable
              key={step}
              onPress={() => {
                void Haptics.selectionAsync();
                if (!layer.enabled) onToggleMute(layer.stemId);
                onChangeVolume(layer.stemId, step);
              }}
              style={[
                styles.stepChip,
                {
                  backgroundColor: isNear ? `${accentHex}26` : 'transparent',
                  borderColor: isNear ? accentHex : palette.parchment,
                },
              ]}
            >
              <Text
                style={[
                  styles.stepChipText,
                  {
                    color: isNear ? palette.inkPrimary : palette.inkSecondary,
                    fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
                  },
                ]}
              >
                {Math.round(step * 100)}%
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SoundStudio({
  themeMode = 'daylight',
  affirmations = [],
  initialMode = 'sleep',
  backend,
  resolveAudioAsset,
  affirmationAudioBaseUri = '',
  onPipMoodChange,
  onSavePreset,
}: SoundStudioProps) {
  const palette = getThemePalette(themeMode);

  const resolvedBackend = useMemo(() => {
    if (backend) return backend;
    try {
      return createExpoAudioBackend(resolveAudioAsset);
    } catch {
      return new InMemoryAudioBackend();
    }
  }, [backend, resolveAudioAsset]);

  const engine = useMemo(() => {
    const initialPreset = getPresetsForMode(initialMode)[0];
    return new SoundStudioEngine({
      backend: resolvedBackend,
      initialPreset,
      affirmations,
      affirmationAudioBaseUri,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedBackend]);

  const [snapshot, setSnapshot] = useState<SoundStudioSnapshot>(() =>
    engine.getSnapshot()
  );

  const prevMoodRef = useRef<CompanionMood>(snapshot.pipMood);

  useEffect(() => {
    const unsubscribe = engine.subscribe((next) => {
      setSnapshot(next);
      if (next.pipMood !== prevMoodRef.current) {
        prevMoodRef.current = next.pipMood;
        onPipMoodChange?.(next.pipMood);
      }
    });
    return () => {
      unsubscribe();
      engine.dispose();
    };
  }, [engine, onPipMoodChange]);

  useEffect(() => {
    engine.setAffirmations(affirmations);
  }, [engine, affirmations]);

  const modePresets = useMemo(
    () => getPresetsForMode(snapshot.mode),
    [snapshot.mode]
  );

  const handleTogglePlay = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (snapshot.isPlaying) {
      engine.pause();
    } else {
      await engine.play();
      engine.startTicker(1000);
    }
  }, [engine, snapshot.isPlaying]);

  const handleSelectMode = useCallback(
    (mode: SoundStudioMode) => {
      void Haptics.selectionAsync();
      engine.setMode(mode);
    },
    [engine]
  );

  const handleSelectPreset = useCallback(
    (preset: SoundPreset) => {
      void Haptics.selectionAsync();
      engine.loadPreset(preset);
    },
    [engine]
  );

  const handleSelectTimer = useCallback(
    (minutes: FadeOutTimerMinutes) => {
      void Haptics.selectionAsync();
      engine.setTimerMinutes(minutes);
    },
    [engine]
  );

  const handleSaveCurrentMix = useCallback(() => {
    if (!onSavePreset) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const customPreset: SoundPreset = {
      id: `custom_${Date.now()}`,
      title: `${snapshot.presetTitle} (Custom)`,
      subtitle: 'Personal studio mix',
      mode: snapshot.mode,
      layers: snapshot.layers.map((l) => ({ ...l })),
      defaultTimerMinutes: snapshot.timerMinutes,
      fadeOutSeconds: snapshot.fadeOutSeconds,
      affirmationIntervalSec: snapshot.affirmationIntervalSec,
      enableVoiceLoop: snapshot.voiceLoopEnabled,
      isBuiltIn: false,
    };
    onSavePreset(customPreset);
  }, [onSavePreset, snapshot]);

  const timerProgressRatio =
    snapshot.timerMinutes > 0
      ? clamp01(snapshot.remainingSeconds / (snapshot.timerMinutes * 60))
      : 1;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.paper }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header + Pip Sleeping State Indicator */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.eyebrow, { color: palette.inkSecondary }]}>
            OFFLINE SOUND SANCTUARY
          </Text>
          <Text style={[styles.heading, { color: palette.inkPrimary }]}>
            Sound Studio
          </Text>
        </View>

        <View
          style={[
            styles.pipBadge,
            {
              backgroundColor:
                snapshot.pipMood === 'sleeping'
                  ? `${palette.shieldIndigo}26`
                  : palette.parchment,
              borderColor:
                snapshot.pipMood === 'sleeping'
                  ? palette.shieldIndigo
                  : palette.parchment,
            },
          ]}
        >
          <Moon
            size={14}
            color={
              snapshot.pipMood === 'sleeping'
                ? palette.shieldIndigo
                : palette.inkSecondary
            }
          />
          <Text
            style={[
              styles.pipBadgeText,
              {
                color:
                  snapshot.pipMood === 'sleeping'
                    ? palette.shieldIndigo
                    : palette.inkSecondary,
              },
            ]}
          >
            {snapshot.pipMood === 'sleeping'
              ? 'Pip: Sleeping (Quilt)'
              : 'Pip: Listening Calmly'}
          </Text>
        </View>
      </View>

      {/* Mode Tabs */}
      <View
        style={[
          styles.tabsBar,
          { backgroundColor: palette.parchment },
        ]}
      >
        {MODE_TABS.map((tab) => {
          const active = snapshot.mode === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => handleSelectMode(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.tabButton,
                active && {
                  backgroundColor: palette.card,
                  borderColor: palette.gold,
                  borderWidth: 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabTitle,
                  {
                    color: active ? palette.inkPrimary : palette.inkSecondary,
                  },
                ]}
              >
                {tab.label}
              </Text>
              <Text
                style={[
                  styles.tabHint,
                  { color: palette.inkSecondary },
                ]}
                numberOfLines={1}
              >
                {tab.hint}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Quick Presets */}
      <View style={styles.sectionHeader}>
        <Sparkles size={15} color={palette.gold} />
        <Text style={[styles.sectionLabel, { color: palette.inkPrimary }]}>
          Curated Presets
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetRow}
      >
        {modePresets.map((preset) => {
          const selected = snapshot.presetId === preset.id;
          return (
            <Pressable
              key={preset.id}
              onPress={() => handleSelectPreset(preset)}
              style={[
                styles.presetCard,
                {
                  backgroundColor: selected
                    ? `${palette.emerald}1A`
                    : palette.card,
                  borderColor: selected ? palette.emerald : palette.parchment,
                },
              ]}
            >
              <Text
                style={[styles.presetTitle, { color: palette.inkPrimary }]}
                numberOfLines={1}
              >
                {preset.title}
              </Text>
              <Text
                style={[styles.presetSubtitle, { color: palette.inkSecondary }]}
                numberOfLines={2}
              >
                {preset.subtitle}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Active Affirmation Banner (when playing voice loop) */}
      {snapshot.voiceLoopEnabled ? (
        <View
          style={[
            styles.voicePanel,
            {
              backgroundColor: palette.card,
              borderColor: snapshot.isAffirmationPlaying
                ? palette.gold
                : palette.parchment,
            },
          ]}
        >
          <View style={styles.voiceTopRow}>
            <View style={styles.voiceTitleGroup}>
              <Mic size={16} color={palette.gold} />
              <Text style={[styles.voiceTitle, { color: palette.inkPrimary }]}>
                Personal Voice Interleave
              </Text>
            </View>
            <Pressable
              onPress={() => engine.setVoiceLoopEnabled(!snapshot.voiceLoopEnabled)}
              style={[
                styles.togglePill,
                { backgroundColor: `${palette.emerald}22` },
              ]}
            >
              <Text style={[styles.togglePillText, { color: palette.emerald }]}>
                ON
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.voiceQuote, { color: palette.inkPrimary }]}>
            {snapshot.activeAffirmation
              ? `“${snapshot.activeAffirmation.textContent}”`
              : affirmations.length > 0
              ? `Next self-affirmation in ${snapshot.nextAffirmationInSec ?? snapshot.affirmationIntervalSec}s`
              : 'Pin an affirmation in your Vault to hear your own voice over the mix.'}
          </Text>

          <View style={styles.intervalRow}>
            {AFFIRMATION_INTERVAL_PRESETS.map((sec) => {
              const active = snapshot.affirmationIntervalSec === sec;
              return (
                <Pressable
                  key={sec}
                  onPress={() => engine.setAffirmationIntervalSec(sec)}
                  style={[
                    styles.intervalChip,
                    {
                      backgroundColor: active
                        ? `${palette.gold}28`
                        : palette.parchment,
                      borderColor: active ? palette.gold : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.intervalChipText,
                      {
                        color: active
                          ? palette.inkPrimary
                          : palette.inkSecondary,
                        fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
                      },
                    ]}
                  >
                    Every {sec}s
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <Pressable
          onPress={() => engine.setVoiceLoopEnabled(true)}
          style={[
            styles.voiceEnableChip,
            {
              backgroundColor: palette.card,
              borderColor: palette.parchment,
            },
          ]}
        >
          <Mic size={15} color={palette.inkSecondary} />
          <Text style={[styles.voiceEnableText, { color: palette.inkSecondary }]}>
            Add Personal Voice Affirmation Loop
          </Text>
        </Pressable>
      )}

      {/* Multi-Layer Pigment Mixer */}
      <View style={styles.sectionHeader}>
        <Volume2 size={15} color={palette.emerald} />
        <Text style={[styles.sectionLabel, { color: palette.inkPrimary }]}>
          Pigment Soundscape Mixer
        </Text>
      </View>

      <View style={styles.layersList}>
        {snapshot.layers.map((layer) => {
          const stem = getStemById(layer.stemId);
          return (
            <PigmentVolumeSlider
              key={layer.stemId}
              layer={layer}
              accentHex={stem?.accentHex ?? palette.emerald}
              palette={palette}
              onChangeVolume={(id, vol) => engine.setLayerVolume(id, vol)}
              onToggleMute={(id) => engine.toggleLayerMute(id)}
            />
          );
        })}
      </View>

      {/* Sleep / Focus Fade-Out Timer Dial */}
      <View
        style={[
          styles.timerCard,
          {
            backgroundColor: palette.card,
            borderColor: palette.parchment,
          },
        ]}
      >
        <View style={styles.timerHeader}>
          <View style={styles.timerTitleWrap}>
            <Timer size={16} color={palette.shieldIndigo} />
            <Text style={[styles.timerTitle, { color: palette.inkPrimary }]}>
              Sleep & Focus Fade-Out Timer
            </Text>
          </View>
          <Text
            style={[
              styles.timerReadout,
              {
                color: snapshot.isFadingOut
                  ? palette.terracotta
                  : palette.inkPrimary,
                fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
              },
            ]}
          >
            {snapshot.timerMinutes === 0
              ? 'Continuous'
              : formatCountdownMMSS(snapshot.remainingSeconds)}
          </Text>
        </View>

        {snapshot.timerMinutes > 0 ? (
          <View
            style={[
              styles.timerDialTrack,
              { backgroundColor: palette.parchment },
            ]}
          >
            <View
              style={[
                styles.timerDialFill,
                {
                  width: `${Math.round(timerProgressRatio * 100)}%`,
                  backgroundColor: snapshot.isFadingOut
                    ? palette.terracotta
                    : palette.shieldIndigo,
                },
              ]}
            />
          </View>
        ) : null}

        <Text style={[styles.fadeHint, { color: palette.inkSecondary }]}>
          {snapshot.isFadingOut
            ? `Gently fading volume (${Math.round(snapshot.fadeFactor * 100)}%)...`
            : `Smooth ${snapshot.fadeOutSeconds}s linear fade-out to silence before pause.`}
        </Text>

        <View style={styles.timerPresetsRow}>
          <Pressable
            onPress={() => handleSelectTimer(0)}
            style={[
              styles.timerChip,
              {
                backgroundColor:
                  snapshot.timerMinutes === 0
                    ? `${palette.shieldIndigo}28`
                    : palette.parchment,
                borderColor:
                  snapshot.timerMinutes === 0
                    ? palette.shieldIndigo
                    : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.timerChipText,
                {
                  color:
                    snapshot.timerMinutes === 0
                      ? palette.inkPrimary
                      : palette.inkSecondary,
                },
              ]}
            >
              ∞
            </Text>
          </Pressable>

          {SLEEP_TIMER_PRESETS.map((min) => {
            const active = snapshot.timerMinutes === min;
            return (
              <Pressable
                key={min}
                onPress={() => handleSelectTimer(min)}
                style={[
                  styles.timerChip,
                  {
                    backgroundColor: active
                      ? `${palette.shieldIndigo}28`
                      : palette.parchment,
                    borderColor: active ? palette.shieldIndigo : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.timerChipText,
                    {
                      color: active
                        ? palette.inkPrimary
                        : palette.inkSecondary,
                      fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
                    },
                  ]}
                >
                  {min}m
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Transport Controls */}
      <View style={styles.transportRow}>
        <Pressable
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            engine.stop();
          }}
          accessibilityRole="button"
          accessibilityLabel="Reset and stop audio"
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: palette.card,
              borderColor: palette.parchment,
            },
          ]}
        >
          <RotateCcw size={18} color={palette.inkPrimary} />
          <Text style={[styles.secondaryBtnText, { color: palette.inkPrimary }]}>
            Reset
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void handleTogglePlay();
          }}
          accessibilityRole="button"
          accessibilityLabel={snapshot.isPlaying ? 'Pause soundscape' : 'Play soundscape'}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: snapshot.isPlaying
                ? palette.terracotta
                : palette.emerald,
            },
          ]}
        >
          {snapshot.isPlaying ? (
            <Pause size={20} color="#FFFDF8" />
          ) : (
            <Play size={20} color="#FFFDF8" />
          )}
          <Text style={styles.primaryBtnText}>
            {snapshot.isPlaying ? 'Pause Studio' : 'Play Soundscape'}
          </Text>
        </Pressable>

        {onSavePreset ? (
          <Pressable
            onPress={handleSaveCurrentMix}
            accessibilityRole="button"
            accessibilityLabel="Save custom mix"
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: palette.card,
                borderColor: palette.parchment,
              },
            ]}
          >
            <Save size={18} color={palette.inkPrimary} />
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 18,
    paddingBottom: 36,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  heading: {
    fontSize: 26,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY_TOKENS.displayFallback,
    marginTop: 2,
  },
  pipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  pipBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabsBar: {
    flexDirection: 'row',
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    padding: 4,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: MOTION_TOKENS.spacing.tileRadius,
    alignItems: 'center',
  },
  tabTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  tabHint: {
    fontSize: 10,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  presetRow: {
    gap: 10,
    paddingVertical: 2,
  },
  presetCard: {
    width: 178,
    padding: 12,
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
  },
  presetTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  presetSubtitle: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  voicePanel: {
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  voiceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  voiceTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voiceTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  togglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  togglePillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  voiceQuote: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: TYPOGRAPHY_TOKENS.editorialFallback,
    fontStyle: 'italic',
  },
  intervalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  intervalChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  intervalChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  voiceEnableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: MOTION_TOKENS.spacing.tileRadius,
    borderWidth: 1,
  },
  voiceEnableText: {
    fontSize: 13,
    fontWeight: '600',
  },
  layersList: {
    gap: 10,
  },
  layerCard: {
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  layerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  layerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pigmentSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  layerTextWrap: {
    flex: 1,
  },
  layerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  layerSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  layerControlsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  volumePctText: {
    fontSize: 12,
    fontWeight: '700',
    minWidth: 42,
    textAlign: 'right',
  },
  muteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderTrack: {
    height: 14,
    borderRadius: 7,
    justifyContent: 'center',
    overflow: 'visible',
    position: 'relative',
  },
  sliderFill: {
    height: 14,
    borderRadius: 7,
  },
  sliderThumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    top: -4,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepChip: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  stepChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timerCard: {
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  timerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  timerReadout: {
    fontSize: 18,
    fontWeight: '800',
  },
  timerDialTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  timerDialFill: {
    height: 8,
    borderRadius: 4,
  },
  fadeHint: {
    fontSize: 12,
  },
  timerPresetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timerChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  timerChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
  },
  primaryBtnText: {
    color: '#FFFDF8',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderRadius: MOTION_TOKENS.spacing.cardRadius,
    borderWidth: 1.5,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
