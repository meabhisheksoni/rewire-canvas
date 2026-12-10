import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurMask, Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {
  Check,
  Gamepad2,
  Pause,
  Play,
  RotateCw,
  Shield,
  Sparkles,
  Volume2,
  Wind,
  X,
} from 'lucide-react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  MOTION_TOKENS,
  TWILIGHT_PALETTE,
  TYPOGRAPHY_TOKENS,
} from '../../theme/tokens.ts';
import type { TriggerTag, UrgeSession } from '../core/types.ts';
import {
  DoodlePreview,
  resolveDefaultAffirmationAudioUri,
} from '../affirmations/AffirmationsVault.tsx';
import {
  type PersonalAffirmation,
  TRIGGER_TAG_LABELS,
  formatAudioDuration,
  getSosCarouselDeck,
  hasVoiceMemo,
  resolveDoodleStrokes,
} from '../affirmations/affirmationsLogic.ts';
import {
  PLASTICITY_WINDOW_DURATION_SEC,
  type SosCompletionResult,
  type SosSessionState,
  completeSosSurfed,
  createSosSessionState,
  exitSosEarly,
  pauseHoldToSurf,
  redirectFromSos,
  setSosTriggerTag,
  startHoldToSurf,
  tickSosWindow,
} from './sosEngine.ts';

export interface SosUrgeShieldModalProps {
  visible: boolean;
  affirmations: readonly PersonalAffirmation[];
  habitId?: string | null;
  companionName?: string;
  initialTriggerTag?: TriggerTag | null;
  targetDurationSec?: number;
  onClose: () => void;
  onResolve: (result: SosCompletionResult) => void | Promise<void>;
  onLaunchMicroGame?: (session: UrgeSession) => void;
  onLaunchSoundscape?: (session: UrgeSession) => void;
  onOpenVault?: () => void;
  onPlayAffirmationAudio?: (
    affirmation: PersonalAffirmation
  ) => void | Promise<void>;
  onDuckBackgroundAudio?: (ducked: boolean) => void;
  resolveAudioUri?: (audioFileName: string) => string;
}

const HALO_CANVAS_SIZE = 188;
const HALO_CENTER = HALO_CANVAS_SIZE / 2;

const REFLECTION_TAGS: readonly TriggerTag[] = [
  'late_night',
  'boredom',
  'stress',
  'loneliness',
  'social',
  'fatigue',
  'other',
];

export function SosUrgeShieldModal({
  visible,
  affirmations,
  habitId = null,
  companionName = 'Pip',
  initialTriggerTag = null,
  targetDurationSec = PLASTICITY_WINDOW_DURATION_SEC,
  onClose,
  onResolve,
  onLaunchMicroGame,
  onLaunchSoundscape,
  onOpenVault,
  onPlayAffirmationAudio,
  onDuckBackgroundAudio,
  resolveAudioUri = resolveDefaultAffirmationAudioUri,
}: SosUrgeShieldModalProps) {
  const palette = TWILIGHT_PALETTE;

  const [session, setSession] = useState<SosSessionState>(() =>
    createSosSessionState({
      habitId,
      triggerTag: initialTriggerTag,
      targetDurationSec,
    })
  );
  const [cardIndex, setCardIndex] = useState(0);
  const [reflectionOpen, setReflectionOpen] = useState(false);

  const player = useAudioPlayer(null, { updateInterval: 200 });
  const playerStatus = useAudioPlayerStatus(player);
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);

  const haloScale = useSharedValue(0.62);
  const haloOpacity = useSharedValue(0.75);
  const prevPhaseRef = useRef(session.breath.phase);
  const lastHapticAtRef = useRef(0);
  const completedHapticFiredRef = useRef(false);

  // Reset session cleanly each time the overlay opens
  useEffect(() => {
    if (visible) {
      setSession(
        createSosSessionState({
          habitId,
          triggerTag: initialTriggerTag,
          targetDurationSec,
        })
      );
      setCardIndex(0);
      setReflectionOpen(false);
      completedHapticFiredRef.current = false;
      lastHapticAtRef.current = 0;
      haloScale.value = 0.62;
      haloOpacity.value = 0.75;
    } else {
      try {
        player.pause();
      } catch {
        // Ignore if released
      }
      setPlayingCardId(null);
      onDuckBackgroundAudio?.(false);
    }
  }, [
    habitId,
    haloOpacity,
    haloScale,
    initialTriggerTag,
    onDuckBackgroundAudio,
    player,
    targetDurationSec,
    visible,
  ]);

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      setPlayingCardId(null);
      onDuckBackgroundAudio?.(false);
    }
  }, [onDuckBackgroundAudio, playerStatus.didJustFinish]);

  const deck = useMemo(
    () =>
      getSosCarouselDeck(affirmations, {
        habitId,
        triggerTag: session.triggerTag,
      }),
    [affirmations, habitId, session.triggerTag]
  );

  const currentCard =
    deck.length > 0 ? deck[cardIndex % deck.length] : null;
  const currentDoodle = useMemo(
    () => (currentCard ? resolveDoodleStrokes(currentCard) : []),
    [currentCard]
  );
  const currentHasAudio = currentCard ? hasVoiceMemo(currentCard) : false;

  // Drive Reanimated breathing halo & phase-change haptic cue
  useEffect(() => {
    if (!visible) return;
    haloScale.value = withTiming(session.breath.haloScale, {
      duration: 180,
      easing: Easing.inOut(Easing.ease),
    });
    haloOpacity.value = withSpring(
      session.status === 'holding' ? 0.96 : 0.72,
      MOTION_TOKENS.paperSpring
    );

    if (
      session.status === 'holding' &&
      prevPhaseRef.current !== session.breath.phase
    ) {
      prevPhaseRef.current = session.breath.phase;
      void Haptics.selectionAsync().catch(() => undefined);
    }
  }, [
    haloOpacity,
    haloScale,
    session.breath.haloScale,
    session.breath.phase,
    session.status,
    visible,
  ]);

  // 100ms plasticity window ticker + slowing 60 -> 48 BPM heartbeat haptics while holding
  useEffect(() => {
    if (!visible || session.status !== 'holding') {
      return;
    }

    const timer = setInterval(() => {
      const now = Date.now();
      setSession((prev) => {
        if (prev.status !== 'holding') return prev;
        const next = tickSosWindow(prev, 0.1, now);

        if (now - lastHapticAtRef.current >= next.hapticIntervalMs) {
          lastHapticAtRef.current = now;
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(
            () => undefined
          );
        }

        if (next.status === 'completed' && !completedHapticFiredRef.current) {
          completedHapticFiredRef.current = true;
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success
          ).catch(() => undefined);
        }
        return next;
      });
    }, 100);

    return () => clearInterval(timer);
  }, [session.status, visible]);

  const haloAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
    opacity: haloOpacity.value,
  }));

  const handlePressInHold = useCallback(() => {
    lastHapticAtRef.current = Date.now();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
      () => undefined
    );
    setSession((prev) => startHoldToSurf(prev));
  }, []);

  const handlePressOutHold = useCallback(() => {
    setSession((prev) => pauseHoldToSurf(prev));
  }, []);

  const handleToggleCardVoice = useCallback(async () => {
    if (!currentCard || !currentCard.audioFileName) return;
    if (playingCardId === currentCard.id && playerStatus.playing) {
      player.pause();
      setPlayingCardId(null);
      onDuckBackgroundAudio?.(false);
      return;
    }

    try {
      onDuckBackgroundAudio?.(true);
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      player.replace(resolveAudioUri(currentCard.audioFileName));
      await player.seekTo(0);
      player.play();
      setPlayingCardId(currentCard.id);
      await onPlayAffirmationAudio?.(currentCard);
    } catch {
      setPlayingCardId(null);
      onDuckBackgroundAudio?.(false);
    }
  }, [
    currentCard,
    onDuckBackgroundAudio,
    onPlayAffirmationAudio,
    player,
    playerStatus.playing,
    playingCardId,
    resolveAudioUri,
  ]);

  const handleNextCard = useCallback(() => {
    if (deck.length <= 1) return;
    if (playerStatus.playing) {
      player.pause();
      setPlayingCardId(null);
      onDuckBackgroundAudio?.(false);
    }
    setCardIndex((prev) => (prev + 1) % deck.length);
  }, [deck.length, onDuckBackgroundAudio, player, playerStatus.playing]);

  const handleWinSurfed = useCallback(async () => {
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success
    ).catch(() => undefined);
    const result = completeSosSurfed(session);
    await onResolve(result);
    onClose();
  }, [onClose, onResolve, session]);

  const handleDismissX = useCallback(async () => {
    const result = exitSosEarly(session, { outcome: 'paused' });
    if (result) {
      await onResolve(result);
    }
    onClose();
  }, [onClose, onResolve, session]);

  const handleLogEarlyExit = useCallback(
    async (outcome: 'paused' | 'relapsed') => {
      const result = exitSosEarly(session, {
        outcome,
        forceLog: true,
      });
      if (result) {
        await onResolve(result);
      }
      onClose();
    },
    [onClose, onResolve, session]
  );

  const handleRedirect = useCallback(
    (destination: 'micro_game' | 'soundscape') => {
      const { urgeSession } = redirectFromSos(session, destination);
      onClose();
      if (destination === 'micro_game') {
        onLaunchMicroGame?.(urgeSession);
      } else {
        onLaunchSoundscape?.(urgeSession);
      }
    },
    [onClose, onLaunchMicroGame, onLaunchSoundscape, session]
  );

  const remainingRounded = Math.ceil(session.remainingSec);
  const progressPct = Math.round(session.progress * 100);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => void handleDismissX()}
    >
      <View style={[styles.backdrop, { backgroundColor: palette.paper }]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Shield Header */}
          <View style={styles.topRow}>
            <View
              style={[
                styles.shieldPill,
                { backgroundColor: palette.parchment },
              ]}
            >
              <Shield size={15} color={palette.emerald} />
              <Text
                style={[styles.shieldPillText, { color: palette.inkPrimary }]}
              >
                60-Second Plasticity Window
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close SOS Urge Shield"
              onPress={() => void handleDismissX()}
              style={[styles.closeBtn, { backgroundColor: palette.card }]}
            >
              <X size={18} color={palette.inkPrimary} />
            </Pressable>
          </View>

          {/* Pip Shielding Banner */}
          <View
            style={[
              styles.pipBanner,
              {
                backgroundColor: palette.card,
                borderColor: palette.shieldIndigo,
              },
            ]}
          >
            <View
              style={[
                styles.pipUmbrellaBadge,
                { backgroundColor: palette.shieldIndigo },
              ]}
            >
              <Sparkles size={18} color={palette.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.pipTitle, { color: palette.inkPrimary }]}
              >
                {companionName} put the umbrella up
              </Text>
              <Text
                style={[styles.pipCopy, { color: palette.inkSecondary }]}
              >
                {session.status === 'completed'
                  ? 'You rode out the full 60 seconds. Notice the wave settling.'
                  : 'Stay with me for 60 seconds—read what calm-you wrote.'}
              </Text>
            </View>
          </View>

          {/* Pinned Personal Affirmation Carousel */}
          <View
            style={[
              styles.affirmationCard,
              {
                backgroundColor: palette.card,
                borderColor: palette.parchment,
              },
            ]}
          >
            <View style={styles.affirmationHeader}>
              <Text style={[styles.eyebrow, { color: palette.gold }]}>
                {currentCard?.isPinnedForSos
                  ? 'YOUR OWN REMINDER (PINNED)'
                  : 'YOUR OWN REMINDER'}
              </Text>
              {deck.length > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleNextCard}
                  style={[
                    styles.nextCardBtn,
                    { backgroundColor: palette.parchment },
                  ]}
                >
                  <RotateCw size={13} color={palette.inkPrimary} />
                  <Text
                    style={[
                      styles.nextCardText,
                      { color: palette.inkPrimary },
                    ]}
                  >
                    Next Card ({(cardIndex % deck.length) + 1}/{deck.length})
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {currentCard ? (
              <>
                <Text
                  style={[
                    styles.affirmationQuote,
                    { color: palette.inkPrimary },
                  ]}
                >
                  “{currentCard.textContent}”
                </Text>

                {currentDoodle.length > 0 ? (
                  <DoodlePreview
                    strokes={currentDoodle}
                    palette={palette}
                    height={112}
                  />
                ) : null}

                <View style={styles.affirmationFooter}>
                  {currentCard.triggerTag ? (
                    <View
                      style={[
                        styles.tagPill,
                        { backgroundColor: palette.parchment },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tagPillText,
                          { color: palette.inkSecondary },
                        ]}
                      >
                        #{TRIGGER_TAG_LABELS[currentCard.triggerTag]}
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}

                  {currentHasAudio ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleToggleCardVoice()}
                      style={[
                        styles.voiceMemoBtn,
                        { backgroundColor: palette.shieldIndigo },
                      ]}
                    >
                      {playingCardId === currentCard.id &&
                      playerStatus.playing ? (
                        <Pause size={14} color="#FFFDF8" />
                      ) : (
                        <Play size={14} color="#FFFDF8" />
                      )}
                      <Text style={styles.voiceMemoBtnText}>
                        {playingCardId === currentCard.id &&
                        playerStatus.playing
                          ? 'Pause Voice Memo'
                          : `Play My ${formatAudioDuration(currentCard.audioDurationMs)} Voice Memo`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </>
            ) : (
              <View style={styles.emptyDeckBox}>
                <Text
                  style={[
                    styles.emptyDeckText,
                    { color: palette.inkSecondary },
                  ]}
                >
                  Save a short note or voice memo in your Affirmations Vault so
                  your own words greet you here next time.
                </Text>
                {onOpenVault ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onClose();
                      onOpenVault();
                    }}
                    style={[
                      styles.vaultCtaBtn,
                      { backgroundColor: palette.shieldIndigo },
                    ]}
                  >
                    <Text style={styles.voiceMemoBtnText}>
                      Open Affirmations Vault
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>

          {/* Expanding Watercolor Breathing Halo + Hold-to-Surf Anchor */}
          <View style={styles.haloSection}>
            <View style={styles.haloStage}>
              <Animated.View style={[styles.haloCanvasWrap, haloAnimatedStyle]}>
                <Canvas style={styles.haloCanvas}>
                  <Circle
                    cx={HALO_CENTER}
                    cy={HALO_CENTER}
                    r={HALO_CENTER - 10}
                  >
                    <RadialGradient
                      c={vec(HALO_CENTER, HALO_CENTER)}
                      r={HALO_CENTER - 10}
                      colors={[
                        palette.emerald,
                        palette.shieldIndigo,
                        'rgba(94, 129, 172, 0.08)',
                      ]}
                    />
                    <BlurMask blur={14} style="normal" />
                  </Circle>
                </Canvas>
              </Animated.View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hold to surf the urge wave for 60 seconds"
                onPressIn={handlePressInHold}
                onPressOut={handlePressOutHold}
                style={[
                  styles.holdCoreButton,
                  {
                    backgroundColor:
                      session.status === 'completed'
                        ? palette.emerald
                        : session.status === 'holding'
                          ? palette.shieldIndigo
                          : palette.card,
                    borderColor:
                      session.status === 'holding'
                        ? palette.emerald
                        : palette.shieldIndigo,
                  },
                ]}
              >
                <Wind
                  size={20}
                  color={
                    session.status === 'completed' ||
                    session.status === 'holding'
                      ? '#FFFDF8'
                      : palette.emerald
                  }
                />
                <Text
                  style={[
                    styles.holdMainLabel,
                    {
                      color:
                        session.status === 'completed' ||
                        session.status === 'holding'
                          ? '#FFFDF8'
                          : palette.inkPrimary,
                    },
                  ]}
                >
                  {session.status === 'completed'
                    ? 'Wave Surfed'
                    : session.status === 'holding'
                      ? session.breath.label
                      : 'HOLD TO SURF'}
                </Text>
                <Text
                  style={[
                    styles.holdSubLabel,
                    {
                      color:
                        session.status === 'completed' ||
                        session.status === 'holding'
                          ? '#F2ECE1'
                          : palette.inkSecondary,
                    },
                  ]}
                >
                  {session.status === 'completed'
                    ? '60s complete'
                    : `${remainingRounded}s · ${Math.round(session.currentBpm)} BPM`}
                </Text>
              </Pressable>
            </View>

            {/* Progress Bar + 4-4-6 Cadence Readout */}
            <View style={styles.progressWrap}>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: palette.parchment },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progressPct}%`,
                      backgroundColor: palette.emerald,
                    },
                  ]}
                />
              </View>
              <Text
                style={[styles.cadenceText, { color: palette.inkSecondary }]}
              >
                4s Inhale · 4s Hold · 6s Exhale ({progressPct}%)
              </Text>
            </View>
          </View>

          {/* 1-Tap Redirection Bar */}
          <View style={styles.redirectSection}>
            <Text
              style={[styles.redirectLabel, { color: palette.inkSecondary }]}
            >
              Redirect your hands right now:
            </Text>
            <View style={styles.redirectRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => handleRedirect('micro_game')}
                style={[
                  styles.redirectBtn,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.parchment,
                  },
                ]}
              >
                <Gamepad2 size={16} color={palette.gold} />
                <Text
                  style={[
                    styles.redirectBtnText,
                    { color: palette.inkPrimary },
                  ]}
                >
                  60s Micro-Game
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => handleRedirect('soundscape')}
                style={[
                  styles.redirectBtn,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.parchment,
                  },
                ]}
              >
                <Volume2 size={16} color={palette.sage} />
                <Text
                  style={[
                    styles.redirectBtnText,
                    { color: palette.inkPrimary },
                  ]}
                >
                  Calm Sound
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Resolution Footer */}
          <View style={styles.footerSection}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleWinSurfed()}
              style={[
                styles.winBtn,
                { backgroundColor: palette.emerald },
              ]}
            >
              <Check size={18} color="#1C1B24" />
              <Text style={styles.winBtnText}>
                The urge passed — Paint a Win (+15 Drops)
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setReflectionOpen((prev) => !prev)}
              style={[
                styles.restToggleBtn,
                { borderColor: palette.parchment },
              ]}
            >
              <Text
                style={[
                  styles.restToggleText,
                  { color: palette.inkSecondary },
                ]}
              >
                Log Trigger & Rest (Zero Shame)
              </Text>
            </Pressable>

            {reflectionOpen ? (
              <View
                style={[
                  styles.reflectionBox,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.parchment,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.reflectionPrompt,
                    { color: palette.inkPrimary },
                  ]}
                >
                  What sparked the wave? (Data helps next time)
                </Text>
                <View style={styles.reflectionTagsWrap}>
                  {REFLECTION_TAGS.map((tag) => {
                    const selected = session.triggerTag === tag;
                    return (
                      <Pressable
                        key={tag}
                        onPress={() =>
                          setSession((prev) =>
                            setSosTriggerTag(prev, selected ? null : tag)
                          )
                        }
                        style={[
                          styles.reflectionChip,
                          {
                            backgroundColor: selected
                              ? palette.terracotta
                              : palette.parchment,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: selected ? '#1C1B24' : palette.inkPrimary,
                            fontSize: 12,
                            fontWeight: '600',
                          }}
                        >
                          {TRIGGER_TAG_LABELS[tag]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.reflectionActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleLogEarlyExit('paused')}
                    style={[
                      styles.reflectionActionBtn,
                      { backgroundColor: palette.shieldIndigo },
                    ]}
                  >
                    <Text style={styles.reflectionActionText}>
                      Pause & Step Back
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleLogEarlyExit('relapsed')}
                    style={[
                      styles.reflectionActionBtn,
                      { backgroundColor: palette.terracotta },
                    ]}
                  >
                    <Text style={[styles.reflectionActionText, { color: '#1C1B24' }]}>
                      Log Slip & Rest
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    paddingTop: 48,
    paddingHorizontal: 18,
  },
  scrollContent: {
    paddingBottom: 36,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  shieldPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
  },
  pipUmbrellaBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  pipCopy: {
    fontSize: 12,
    lineHeight: 17,
  },
  affirmationCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  affirmationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  nextCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  nextCardText: {
    fontSize: 11,
    fontWeight: '700',
  },
  affirmationQuote: {
    fontFamily: TYPOGRAPHY_TOKENS.editorialFamily,
    fontSize: 17,
    lineHeight: 25,
  },
  affirmationFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  voiceMemoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
  },
  voiceMemoBtnText: {
    color: '#FFFDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyDeckBox: {
    gap: 10,
  },
  emptyDeckText: {
    fontSize: 13,
    lineHeight: 19,
  },
  vaultCtaBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  haloSection: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  haloStage: {
    width: HALO_CANVAS_SIZE,
    height: HALO_CANVAS_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloCanvasWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloCanvas: {
    width: HALO_CANVAS_SIZE,
    height: HALO_CANVAS_SIZE,
  },
  holdCoreButton: {
    width: 134,
    height: 134,
    borderRadius: 67,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
  },
  holdMainLabel: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  holdSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
  },
  progressWrap: {
    width: '100%',
    gap: 6,
    alignItems: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  cadenceText: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: [...TYPOGRAPHY_TOKENS.tabularFontVariant],
  },
  redirectSection: {
    gap: 8,
  },
  redirectLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  redirectRow: {
    flexDirection: 'row',
    gap: 10,
  },
  redirectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  redirectBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerSection: {
    gap: 10,
    marginTop: 4,
  },
  winBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  winBtnText: {
    color: '#1C1B24',
    fontSize: 15,
    fontWeight: '800',
  },
  restToggleBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  restToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  reflectionBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  reflectionPrompt: {
    fontSize: 13,
    fontWeight: '700',
  },
  reflectionTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reflectionChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
  },
  reflectionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  reflectionActionBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  reflectionActionText: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
  },
});
