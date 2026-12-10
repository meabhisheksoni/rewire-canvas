import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import {
  Mic,
  Palette,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';

import {
  TYPOGRAPHY_TOKENS,
  getThemePalette,
  type CanvasThemePalette,
  type ThemeMode,
} from '../../theme/tokens.ts';
import type { Habit, HabitCategory, TriggerTag } from '../core/types.ts';
import {
  type AffirmationFilterMode,
  DOODLE_BRUSH_WIDTHS,
  DOODLE_CANVAS_HEIGHT,
  DOODLE_CANVAS_WIDTH,
  DOODLE_PALETTE_SWATCHES,
  type DoodlePoint,
  type DoodleStroke,
  MAX_SOS_PINNED_AFFIRMATIONS,
  MAX_VOICE_MEMO_DURATION_MS,
  type PersonalAffirmation,
  STARTER_AFFIRMATION_PROMPTS,
  TRIGGER_TAG_LABELS,
  buildDoodleSvgPath,
  buildOfflineVoiceFileName,
  createAffirmationRecord,
  filterAffirmations,
  formatAudioDuration,
  getStarterPromptsForCategory,
  hasVoiceMemo,
  incrementAffirmationPlayCount,
  resolveDoodleStrokes,
  sanitizeDoodleStrokes,
  serializeDoodleStrokes,
  softDeleteAffirmationRecord,
  toggleAffirmationSosPin,
  validateVoiceMemoDuration,
} from './affirmationsLogic.ts';

export interface RecordedVoiceMemoResult {
  uri: string;
  durationMs: number;
  valid: boolean;
  reason: 'ok' | 'too_short' | 'too_long' | 'invalid';
}

export interface PersistedVoiceMemo {
  audioFileName: string;
  audioUri: string;
  audioDurationMs: number;
  audioSha256: string | null;
}

export function resolveDefaultAffirmationAudioUri(
  audioFileName: string
): string {
  if (
    audioFileName.startsWith('file://') ||
    audioFileName.startsWith('content://') ||
    audioFileName.startsWith('http://') ||
    audioFileName.startsWith('https://')
  ) {
    return audioFileName;
  }
  const cleanRelative = audioFileName.replace(/^\/+/, '');
  return new File(Paths.document, cleanRelative).uri;
}

/**
 * Copies a temporary expo-audio recording into `documentDirectory/affirmations/`
 * and computes its SHA-256 hash for local integrity and deduplicated backup.
 */
export async function persistOfflineVoiceMemo(
  tempUri: string,
  affirmationId: string,
  durationMs: number
): Promise<PersistedVoiceMemo> {
  const validation = validateVoiceMemoDuration(durationMs);
  const clampedMs = validation.clampedMs;
  const relativeFileName = buildOfflineVoiceFileName(affirmationId);

  try {
    const affirmationsDir = new Directory(Paths.document, 'affirmations');
    if (!affirmationsDir.exists) {
      affirmationsDir.create({ intermediates: true, idempotent: true });
    }
    const targetFile = new File(Paths.document, relativeFileName);
    if (targetFile.exists) {
      targetFile.delete();
    }
    const sourceFile = new File(tempUri);
    sourceFile.copy(targetFile);

    let audioSha256: string | null = null;
    try {
      const bytes = await targetFile.bytes();
      const digest = await Crypto.digest(
        Crypto.CryptoDigestAlgorithm.SHA256,
        bytes
      );
      audioSha256 = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      audioSha256 = null;
    }

    return {
      audioFileName: relativeFileName,
      audioUri: targetFile.uri,
      audioDurationMs: clampedMs,
      audioSha256,
    };
  } catch {
    return {
      audioFileName: tempUri,
      audioUri: tempUri,
      audioDurationMs: clampedMs,
      audioSha256: null,
    };
  }
}

/**
 * Hook wrapper around `expo-audio` for offline voice-memo recording (1s-60s),
 * microphone permission resilience, background auto-save, and playback.
 */
export function useVoiceMemoAudio(options?: {
  onAutoStop?: (result: RecordedVoiceMemoResult) => void;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 200);
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const playerStatus = useAudioPlayerStatus(player);

  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const stoppingRef = useRef(false);
  const onAutoStopRef = useRef(options?.onAutoStop);
  onAutoStopRef.current = options?.onAutoStop;

  useEffect(() => {
    if (playerStatus.didJustFinish) {
      setPlayingCardId(null);
    }
  }, [playerStatus.didJustFinish]);

  const stopRecording = useCallback(async (): Promise<RecordedVoiceMemoResult | null> => {
    if (stoppingRef.current || !recorderState.isRecording) {
      return null;
    }
    stoppingRef.current = true;
    const capturedMs = recorderState.durationMillis;
    try {
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      const uri = recorder.uri ?? recorderState.url;
      const check = validateVoiceMemoDuration(capturedMs);
      if (!uri || !check.valid) {
        if (check.reason === 'too_short') {
          setAudioError('Hold or speak for at least 1 second to save a voice memo.');
        }
        return uri
          ? { uri, durationMs: check.clampedMs, valid: false, reason: check.reason }
          : null;
      }
      setAudioError(null);
      return {
        uri,
        durationMs: check.clampedMs,
        valid: true,
        reason: check.reason,
      };
    } catch {
      setAudioError('Could not finalize voice recording cleanly.');
      return null;
    } finally {
      stoppingRef.current = false;
    }
  }, [recorder, recorderState.durationMillis, recorderState.isRecording, recorderState.url]);

  // Auto-stop at 60s cap to keep offline storage and Drive backups lean
  useEffect(() => {
    if (
      recorderState.isRecording &&
      recorderState.durationMillis >= MAX_VOICE_MEMO_DURATION_MS &&
      !stoppingRef.current
    ) {
      void stopRecording().then((res) => {
        if (res && onAutoStopRef.current) {
          onAutoStopRef.current(res);
        }
      });
    }
  }, [recorderState.durationMillis, recorderState.isRecording, stopRecording]);

  // Save partial >=1s recording cleanly if the app backgrounds mid-recording
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (
          (nextState === 'background' || nextState === 'inactive') &&
          recorderState.isRecording &&
          !stoppingRef.current
        ) {
          void stopRecording().then((res) => {
            if (res && onAutoStopRef.current) {
              onAutoStopRef.current(res);
            }
          });
        }
      }
    );
    return () => subscription.remove();
  }, [recorderState.isRecording, stopRecording]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setAudioError(null);
    try {
      if (playerStatus.playing) {
        player.pause();
        setPlayingCardId(null);
      }

      const existing = await getRecordingPermissionsAsync();
      let granted = existing.granted;
      if (!granted) {
        const asked = await requestRecordingPermissionsAsync();
        granted = asked.granted;
      }
      if (!granted) {
        setPermissionDenied(true);
        setAudioError(
          'Microphone permission is off. You can still write notes and draw doodles offline.'
        );
        return false;
      }

      setPermissionDenied(false);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_VOICE_MEMO_DURATION_MS / 1000 });
      return true;
    } catch {
      setAudioError('Unable to start microphone recording on this device.');
      return false;
    }
  }, [player, playerStatus.playing, recorder]);

  const stopPlayback = useCallback(() => {
    try {
      player.pause();
    } catch {
      // Ignore if player already released
    }
    setPlayingCardId(null);
  }, [player]);

  const togglePlayback = useCallback(
    async (cardId: string, audioUri: string): Promise<boolean> => {
      setAudioError(null);
      if (playingCardId === cardId && playerStatus.playing) {
        player.pause();
        setPlayingCardId(null);
        return false;
      }
      try {
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          interruptionMode: 'doNotMix',
        });
        player.replace(audioUri);
        await player.seekTo(0);
        player.play();
        setPlayingCardId(cardId);
        return true;
      } catch {
        setAudioError('Could not play this voice memo.');
        setPlayingCardId(null);
        return false;
      }
    },
    [player, playerStatus.playing, playingCardId]
  );

  return {
    isRecording: recorderState.isRecording,
    recordingDurationMs: recorderState.durationMillis,
    permissionDenied,
    audioError,
    playingCardId,
    isPlaying: playerStatus.playing,
    playbackCurrentTimeSec: playerStatus.currentTime,
    playbackDurationSec: playerStatus.duration,
    startRecording,
    stopRecording,
    togglePlayback,
    stopPlayback,
    clearAudioError: () => setAudioError(null),
  };
}

export interface DoodlePreviewProps {
  strokes: readonly DoodleStroke[];
  palette: CanvasThemePalette;
  height?: number;
}

export function DoodlePreview({
  strokes,
  palette,
  height = 128,
}: DoodlePreviewProps) {
  if (strokes.length === 0) return null;
  return (
    <View
      style={[
        styles.doodlePreviewBox,
        {
          height,
          backgroundColor: palette.paper,
          borderColor: palette.parchment,
        },
      ]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${DOODLE_CANVAS_WIDTH} ${DOODLE_CANVAS_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
      >
        {strokes.map((stroke, idx) => (
          <Path
            key={`${idx}-${stroke.colorHex}`}
            d={stroke.pointsSvgPath}
            stroke={stroke.colorHex}
            strokeWidth={stroke.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </Svg>
    </View>
  );
}

interface FingerDoodlePadProps {
  strokes: readonly DoodleStroke[];
  onChangeStrokes: (next: DoodleStroke[]) => void;
  palette: CanvasThemePalette;
}

function FingerDoodlePad({
  strokes,
  onChangeStrokes,
  palette,
}: FingerDoodlePadProps) {
  const [brushColor, setBrushColor] = useState<string>(
    DOODLE_PALETTE_SWATCHES[0].hex
  );
  const [brushWidth, setBrushWidth] = useState<number>(DOODLE_BRUSH_WIDTHS[1]);
  const [activePoints, setActivePoints] = useState<DoodlePoint[]>([]);
  const [padSize, setPadSize] = useState({
    width: DOODLE_CANVAS_WIDTH,
    height: DOODLE_CANVAS_HEIGHT,
  });

  const activePointsRef = useRef<DoodlePoint[]>([]);
  const padSizeRef = useRef(padSize);
  padSizeRef.current = padSize;
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const brushColorRef = useRef(brushColor);
  brushColorRef.current = brushColor;
  const brushWidthRef = useRef(brushWidth);
  brushWidthRef.current = brushWidth;

  const toVirtualPoint = useCallback(
    (locationX: number, locationY: number): DoodlePoint => {
      const w = Math.max(1, padSizeRef.current.width);
      const h = Math.max(1, padSizeRef.current.height);
      return {
        x: (locationX / w) * DOODLE_CANVAS_WIDTH,
        y: (locationY / h) * DOODLE_CANVAS_HEIGHT,
      };
    },
    []
  );

  const commitActiveStroke = useCallback(() => {
    const pts = activePointsRef.current;
    if (pts.length > 0) {
      const path = buildDoodleSvgPath(pts);
      if (path) {
        const next = sanitizeDoodleStrokes([
          ...strokesRef.current,
          {
            colorHex: brushColorRef.current,
            strokeWidth: brushWidthRef.current,
            pointsSvgPath: path,
          },
        ]);
        onChangeStrokes(next);
      }
    }
    activePointsRef.current = [];
    setActivePoints([]);
  }, [onChangeStrokes]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const pt = toVirtualPoint(
            evt.nativeEvent.locationX,
            evt.nativeEvent.locationY
          );
          activePointsRef.current = [pt];
          setActivePoints([pt]);
        },
        onPanResponderMove: (evt) => {
          const pt = toVirtualPoint(
            evt.nativeEvent.locationX,
            evt.nativeEvent.locationY
          );
          const next = [...activePointsRef.current, pt];
          activePointsRef.current = next;
          setActivePoints(next);
        },
        onPanResponderRelease: () => {
          commitActiveStroke();
        },
        onPanResponderTerminate: () => {
          commitActiveStroke();
        },
      }),
    [commitActiveStroke, toVirtualPoint]
  );

  const activeSvgPath = useMemo(
    () => buildDoodleSvgPath(activePoints),
    [activePoints]
  );

  return (
    <View style={styles.doodlePadContainer}>
      <View style={styles.doodleToolbar}>
        <View style={styles.swatchRow}>
          {DOODLE_PALETTE_SWATCHES.map((swatch) => {
            const selected = swatch.hex === brushColor;
            return (
              <Pressable
                key={swatch.id}
                accessibilityRole="button"
                accessibilityLabel={`Select ${swatch.label} ink`}
                onPress={() => setBrushColor(swatch.hex)}
                style={[
                  styles.swatchDot,
                  {
                    backgroundColor: swatch.hex,
                    borderColor: selected ? palette.gold : palette.parchment,
                    borderWidth: selected ? 3 : 1,
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={styles.brushRow}>
          {DOODLE_BRUSH_WIDTHS.map((widthOption) => {
            const selected = widthOption === brushWidth;
            return (
              <Pressable
                key={widthOption}
                accessibilityRole="button"
                accessibilityLabel={`Brush width ${widthOption}`}
                onPress={() => setBrushWidth(widthOption)}
                style={[
                  styles.brushChip,
                  {
                    backgroundColor: selected
                      ? palette.parchment
                      : palette.card,
                    borderColor: selected
                      ? palette.inkPrimary
                      : palette.parchment,
                  },
                ]}
              >
                <View
                  style={{
                    width: widthOption + 4,
                    height: widthOption + 4,
                    borderRadius: (widthOption + 4) / 2,
                    backgroundColor: brushColor,
                  }}
                />
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undo doodle stroke"
            onPress={() => onChangeStrokes(strokes.slice(0, -1))}
            style={[
              styles.doodleActionBtn,
              { backgroundColor: palette.parchment },
            ]}
          >
            <RotateCcw size={14} color={palette.inkPrimary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear doodle"
            onPress={() => onChangeStrokes([])}
            style={[
              styles.doodleActionBtn,
              { backgroundColor: palette.parchment },
            ]}
          >
            <Trash2 size={14} color={palette.terracotta} />
          </Pressable>
        </View>
      </View>

      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setPadSize({ width, height });
          }
        }}
        {...panResponder.panHandlers}
        style={[
          styles.doodleCanvas,
          {
            backgroundColor: palette.paper,
            borderColor: palette.parchment,
          },
        ]}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${DOODLE_CANVAS_WIDTH} ${DOODLE_CANVAS_HEIGHT}`}
          preserveAspectRatio="none"
        >
          {strokes.map((stroke, idx) => (
            <Path
              key={`${idx}-${stroke.colorHex}`}
              d={stroke.pointsSvgPath}
              stroke={stroke.colorHex}
              strokeWidth={stroke.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
          {activeSvgPath ? (
            <Path
              d={activeSvgPath}
              stroke={brushColor}
              strokeWidth={brushWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
        </Svg>
        {strokes.length === 0 && !activeSvgPath ? (
          <View pointerEvents="none" style={styles.doodleHintOverlay}>
            <Text
              style={[
                styles.doodleHintText,
                { color: palette.inkSecondary },
              ]}
            >
              Draw a symbol or reminder with your finger
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export interface AffirmationsVaultProps {
  affirmations: readonly PersonalAffirmation[];
  habits?: readonly Habit[];
  activeHabitId?: string | null;
  themeMode?: ThemeMode;
  onSaveAffirmation: (
    affirmation: PersonalAffirmation,
    isNew: boolean
  ) => void | Promise<void>;
  onDeleteAffirmation?: (
    affirmation: PersonalAffirmation
  ) => void | Promise<void>;
  onPlayAffirmationAudio?: (
    affirmation: PersonalAffirmation
  ) => void | Promise<void>;
  resolveAudioUri?: (audioFileName: string) => string;
}

const TRIGGER_TAGS: readonly TriggerTag[] = [
  'late_night',
  'boredom',
  'stress',
  'loneliness',
  'social',
  'fatigue',
  'other',
];

export function AffirmationsVault({
  affirmations,
  habits = [],
  activeHabitId = null,
  themeMode = 'daylight',
  onSaveAffirmation,
  onDeleteAffirmation,
  onPlayAffirmationAudio,
  resolveAudioUri = resolveDefaultAffirmationAudioUri,
}: AffirmationsVaultProps) {
  const palette = getThemePalette(themeMode);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<AffirmationFilterMode>('all');
  const [selectedTriggerFilter, setSelectedTriggerFilter] =
    useState<TriggerTag | null>(null);
  const [pinLimitNotice, setPinLimitNotice] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<PersonalAffirmation | null>(
    null
  );
  const [draftText, setDraftText] = useState('');
  const [draftHabitId, setDraftHabitId] = useState<string | null>(
    activeHabitId
  );
  const [draftTriggerTag, setDraftTriggerTag] = useState<TriggerTag | null>(
    null
  );
  const [draftPinSos, setDraftPinSos] = useState(true);
  const [draftStrokes, setDraftStrokes] = useState<DoodleStroke[]>([]);
  const [showDoodlePad, setShowDoodlePad] = useState(false);
  const [draftAudioFileName, setDraftAudioFileName] = useState<string | null>(
    null
  );
  const [draftAudioDurationMs, setDraftAudioDurationMs] = useState(0);
  const [draftAudioSha256, setDraftAudioSha256] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string>(() => `aff_${Date.now()}`);

  const voiceAudio = useVoiceMemoAudio({
    onAutoStop: (recorded) => {
      if (recorded.valid) {
        void persistOfflineVoiceMemo(
          recorded.uri,
          draftId,
          recorded.durationMs
        ).then((saved) => {
          setDraftAudioFileName(saved.audioFileName);
          setDraftAudioDurationMs(saved.audioDurationMs);
          setDraftAudioSha256(saved.audioSha256);
        });
      }
    },
  });

  const activeAffirmations = useMemo(
    () => affirmations.filter((item) => item.deletedAt === null),
    [affirmations]
  );

  const pinnedCount = useMemo(
    () => activeAffirmations.filter((item) => item.isPinnedForSos).length,
    [activeAffirmations]
  );

  const visibleCards = useMemo(
    () =>
      filterAffirmations(activeAffirmations, {
        query: searchQuery,
        mode: filterMode,
        habitId: activeHabitId,
        triggerTag: selectedTriggerFilter,
      }),
    [
      activeAffirmations,
      activeHabitId,
      filterMode,
      searchQuery,
      selectedTriggerFilter,
    ]
  );

  const activeCategory: HabitCategory | undefined = useMemo(() => {
    if (!draftHabitId) return undefined;
    return habits.find((h) => h.id === draftHabitId)?.category;
  }, [draftHabitId, habits]);

  const starterPrompts = useMemo(
    () =>
      activeCategory
        ? getStarterPromptsForCategory(activeCategory)
        : STARTER_AFFIRMATION_PROMPTS,
    [activeCategory]
  );

  const openCreateModal = useCallback(
    (prefill?: { textContent: string; triggerTag: TriggerTag }) => {
      const nextId = `aff_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      setEditingCard(null);
      setDraftId(nextId);
      setDraftText(prefill?.textContent ?? '');
      setDraftHabitId(activeHabitId);
      setDraftTriggerTag(prefill?.triggerTag ?? null);
      setDraftPinSos(pinnedCount < MAX_SOS_PINNED_AFFIRMATIONS);
      setDraftStrokes([]);
      setShowDoodlePad(false);
      setDraftAudioFileName(null);
      setDraftAudioDurationMs(0);
      setDraftAudioSha256(null);
      voiceAudio.clearAudioError();
      setEditorOpen(true);
    },
    [activeHabitId, pinnedCount, voiceAudio]
  );

  const openEditModal = useCallback(
    (card: PersonalAffirmation) => {
      const strokes = resolveDoodleStrokes(card);
      setEditingCard(card);
      setDraftId(card.id);
      setDraftText(card.textContent);
      setDraftHabitId(card.habitId);
      setDraftTriggerTag(card.triggerTag ?? null);
      setDraftPinSos(card.isPinnedForSos);
      setDraftStrokes(strokes);
      setShowDoodlePad(strokes.length > 0);
      setDraftAudioFileName(card.audioFileName);
      setDraftAudioDurationMs(card.audioDurationMs);
      setDraftAudioSha256(card.audioSha256 ?? null);
      voiceAudio.clearAudioError();
      setEditorOpen(true);
    },
    [voiceAudio]
  );

  const handleToggleRecording = useCallback(async () => {
    if (voiceAudio.isRecording) {
      const recorded = await voiceAudio.stopRecording();
      if (recorded && recorded.valid) {
        const saved = await persistOfflineVoiceMemo(
          recorded.uri,
          draftId,
          recorded.durationMs
        );
        setDraftAudioFileName(saved.audioFileName);
        setDraftAudioDurationMs(saved.audioDurationMs);
        setDraftAudioSha256(saved.audioSha256);
      }
      return;
    }
    await voiceAudio.startRecording();
  }, [draftId, voiceAudio]);

  const handleSaveModal = useCallback(async () => {
    const trimmed = draftText.trim();
    if (!trimmed && draftStrokes.length === 0 && !draftAudioFileName) {
      return;
    }

    const now = Date.now();
    if (editingCard) {
      const cleanStrokes = sanitizeDoodleStrokes(draftStrokes);
      const updated: PersonalAffirmation = {
        ...editingCard,
        habitId: draftHabitId,
        textContent: trimmed || 'Personal Doodle Reminder',
        doodleStrokes: cleanStrokes,
        doodleStrokesJson: serializeDoodleStrokes(cleanStrokes),
        audioFileName: draftAudioFileName,
        audioDurationMs: draftAudioDurationMs,
        audioSha256: draftAudioSha256,
        triggerTag: draftTriggerTag,
        isPinnedForSos: draftPinSos,
        revision: editingCard.revision + 1,
        updatedAt: now,
      };
      await onSaveAffirmation(updated, false);
    } else {
      const created = createAffirmationRecord(
        {
          id: draftId,
          habitId: draftHabitId,
          textContent: trimmed || 'Personal Doodle Reminder',
          doodleStrokes: draftStrokes,
          audioFileName: draftAudioFileName,
          audioDurationMs: draftAudioDurationMs,
          audioSha256: draftAudioSha256,
          triggerTag: draftTriggerTag,
          isPinnedForSos:
            draftPinSos && pinnedCount < MAX_SOS_PINNED_AFFIRMATIONS,
        },
        now
      );
      await onSaveAffirmation(created, true);
    }

    voiceAudio.stopPlayback();
    setEditorOpen(false);
  }, [
    draftAudioDurationMs,
    draftAudioFileName,
    draftAudioSha256,
    draftHabitId,
    draftId,
    draftPinSos,
    draftStrokes,
    draftText,
    draftTriggerTag,
    editingCard,
    onSaveAffirmation,
    pinnedCount,
    voiceAudio,
  ]);

  const handleTogglePin = useCallback(
    async (card: PersonalAffirmation) => {
      setPinLimitNotice(null);
      const result = toggleAffirmationSosPin(card, pinnedCount);
      if (result.limitReached) {
        setPinLimitNotice(
          `Up to ${MAX_SOS_PINNED_AFFIRMATIONS} cards can be pinned to SOS at once. Unpin one to swap.`
        );
        return;
      }
      await onSaveAffirmation(result.affirmation, false);
    },
    [onSaveAffirmation, pinnedCount]
  );

  const handleDeleteCard = useCallback(
    async (card: PersonalAffirmation) => {
      if (voiceAudio.playingCardId === card.id) {
        voiceAudio.stopPlayback();
      }
      if (onDeleteAffirmation) {
        await onDeleteAffirmation(card);
        return;
      }
      await onSaveAffirmation(softDeleteAffirmationRecord(card), false);
    },
    [onDeleteAffirmation, onSaveAffirmation, voiceAudio]
  );

  const handlePlayCardAudio = useCallback(
    async (card: PersonalAffirmation) => {
      if (!card.audioFileName) return;
      const uri = resolveAudioUri(card.audioFileName);
      const started = await voiceAudio.togglePlayback(card.id, uri);
      if (started) {
        const incremented = incrementAffirmationPlayCount(card);
        if (onPlayAffirmationAudio) {
          await onPlayAffirmationAudio(incremented);
        } else {
          await onSaveAffirmation(incremented, false);
        }
      }
    },
    [onPlayAffirmationAudio, onSaveAffirmation, resolveAudioUri, voiceAudio]
  );

  const habitTitleById = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of habits) {
      map.set(h.id, h);
    }
    return map;
  }, [habits]);

  return (
    <View style={[styles.root, { backgroundColor: palette.paper }]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.title, { color: palette.inkPrimary }]}>
            Personal Affirmations
          </Text>
          <Text style={[styles.subtitle, { color: palette.inkSecondary }]}>
            Your own words, doodles & voice memos for urge moments
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create personal affirmation"
          onPress={() => openCreateModal()}
          style={[styles.createBtn, { backgroundColor: palette.emerald }]}
        >
          <Plus size={16} color="#FFFDF8" />
          <Text style={styles.createBtnText}>Create</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.searchBar,
          { backgroundColor: palette.card, borderColor: palette.parchment },
        ]}
      >
        <Search size={16} color={palette.inkSecondary} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search reminders or #LateNight..."
          placeholderTextColor={palette.inkSecondary}
          style={[styles.searchInput, { color: palette.inkPrimary }]}
        />
        {searchQuery.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setSearchQuery('')}
          >
            <X size={16} color={palette.inkSecondary} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterChipsRow}
        style={styles.filterScroll}
      >
        {(
          [
            { id: 'all', label: `All (${activeAffirmations.length})` },
            {
              id: 'pinned_sos',
              label: `Pinned to SOS (${pinnedCount}/${MAX_SOS_PINNED_AFFIRMATIONS})`,
            },
            { id: 'voice', label: 'Voice Memos' },
            { id: 'doodle', label: 'Doodles' },
          ] as const
        ).map((tab) => {
          const active = filterMode === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="button"
              onPress={() => setFilterMode(tab.id)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active
                    ? palette.shieldIndigo
                    : palette.card,
                  borderColor: active
                    ? palette.shieldIndigo
                    : palette.parchment,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: active ? '#FFFDF8' : palette.inkPrimary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.triggerFilterRow}
        style={styles.filterScroll}
      >
        {TRIGGER_TAGS.map((tag) => {
          const active = selectedTriggerFilter === tag;
          return (
            <Pressable
              key={tag}
              accessibilityRole="button"
              onPress={() =>
                setSelectedTriggerFilter(active ? null : tag)
              }
              style={[
                styles.triggerFilterChip,
                {
                  backgroundColor: active
                    ? palette.parchment
                    : 'transparent',
                  borderColor: active ? palette.inkPrimary : palette.parchment,
                },
              ]}
            >
              <Text
                style={[
                  styles.triggerFilterText,
                  {
                    color: active ? palette.inkPrimary : palette.inkSecondary,
                  },
                ]}
              >
                #{TRIGGER_TAG_LABELS[tag]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {pinLimitNotice ? (
        <View
          style={[
            styles.noticeBanner,
            { backgroundColor: palette.parchment, borderColor: palette.gold },
          ]}
        >
          <Text style={[styles.noticeText, { color: palette.inkPrimary }]}>
            {pinLimitNotice}
          </Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
      >
        {visibleCards.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.card, borderColor: palette.parchment },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: palette.inkPrimary }]}>
              No affirmation cards here yet
            </Text>
            <Text
              style={[styles.emptySubtitle, { color: palette.inkSecondary }]}
            >
              Tap a starter prompt below to save an anchor for late-night urges
              or focus blocks:
            </Text>
            <View style={styles.starterGrid}>
              {STARTER_AFFIRMATION_PROMPTS.slice(0, 3).map((prompt) => (
                <Pressable
                  key={prompt.id}
                  accessibilityRole="button"
                  onPress={() =>
                    openCreateModal({
                      textContent: prompt.textContent,
                      triggerTag: prompt.triggerTag,
                    })
                  }
                  style={[
                    styles.starterPromptCard,
                    {
                      backgroundColor: palette.paper,
                      borderColor: palette.parchment,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.starterPromptTitle,
                      { color: palette.emerald },
                    ]}
                  >
                    + {prompt.title}
                  </Text>
                  <Text
                    style={[
                      styles.starterPromptBody,
                      { color: palette.inkPrimary },
                    ]}
                    numberOfLines={2}
                  >
                    {prompt.textContent}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          visibleCards.map((card) => {
            const doodleStrokes = resolveDoodleStrokes(card);
            const hasAudio = hasVoiceMemo(card);
            const isPlayingThis =
              voiceAudio.playingCardId === card.id && voiceAudio.isPlaying;
            const linkedHabit = card.habitId
              ? habitTitleById.get(card.habitId)
              : undefined;

            return (
              <View
                key={card.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.card,
                    borderColor: card.isPinnedForSos
                      ? palette.gold
                      : palette.parchment,
                  },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      card.isPinnedForSos
                        ? 'Unpin from SOS Shield'
                        : 'Pin to SOS Shield'
                    }
                    onPress={() => void handleTogglePin(card)}
                    style={[
                      styles.pinToggleBtn,
                      {
                        backgroundColor: card.isPinnedForSos
                          ? palette.gold
                          : palette.parchment,
                      },
                    ]}
                  >
                    {card.isPinnedForSos ? (
                      <Pin size={13} color="#2B2836" />
                    ) : (
                      <PinOff size={13} color={palette.inkSecondary} />
                    )}
                    <Text
                      style={[
                        styles.pinToggleText,
                        {
                          color: card.isPinnedForSos
                            ? '#2B2836'
                            : palette.inkSecondary,
                        },
                      ]}
                    >
                      {card.isPinnedForSos ? 'Pinned to SOS' : 'Pin to SOS'}
                    </Text>
                  </Pressable>

                  <View style={styles.cardActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit affirmation"
                      onPress={() => openEditModal(card)}
                      style={styles.iconBtn}
                    >
                      <Pencil size={15} color={palette.inkSecondary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete affirmation"
                      onPress={() => void handleDeleteCard(card)}
                      style={styles.iconBtn}
                    >
                      <Trash2 size={15} color={palette.terracotta} />
                    </Pressable>
                  </View>
                </View>

                <Text
                  style={[styles.cardQuoteText, { color: palette.inkPrimary }]}
                >
                  “{card.textContent}”
                </Text>

                {doodleStrokes.length > 0 ? (
                  <DoodlePreview strokes={doodleStrokes} palette={palette} />
                ) : null}

                <View style={styles.cardMetaRow}>
                  <View style={styles.metaPills}>
                    {card.triggerTag ? (
                      <View
                        style={[
                          styles.metaTag,
                          { backgroundColor: palette.parchment },
                        ]}
                      >
                        <Text
                          style={[
                            styles.metaTagText,
                            { color: palette.inkPrimary },
                          ]}
                        >
                          #{TRIGGER_TAG_LABELS[card.triggerTag]}
                        </Text>
                      </View>
                    ) : null}
                    {linkedHabit ? (
                      <View
                        style={[
                          styles.metaTag,
                          { backgroundColor: palette.parchment },
                        ]}
                      >
                        <View
                          style={[
                            styles.habitDot,
                            { backgroundColor: linkedHabit.colorHex },
                          ]}
                        />
                        <Text
                          style={[
                            styles.metaTagText,
                            { color: palette.inkPrimary },
                          ]}
                        >
                          {linkedHabit.title}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {hasAudio ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        isPlayingThis ? 'Pause voice memo' : 'Play voice memo'
                      }
                      onPress={() => void handlePlayCardAudio(card)}
                      style={[
                        styles.voicePlayBtn,
                        { backgroundColor: palette.shieldIndigo },
                      ]}
                    >
                      {isPlayingThis ? (
                        <Pause size={14} color="#FFFDF8" />
                      ) : (
                        <Play size={14} color="#FFFDF8" />
                      )}
                      <Text style={styles.voicePlayText}>
                        {isPlayingThis
                          ? 'Playing'
                          : `Voice ${formatAudioDuration(card.audioDurationMs)}`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={editorOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          voiceAudio.stopPlayback();
          setEditorOpen(false);
        }}
      >
        <View style={[styles.modalRoot, { backgroundColor: palette.paper }]}>
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: palette.parchment },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                voiceAudio.stopPlayback();
                setEditorOpen(false);
              }}
            >
              <Text
                style={[
                  styles.modalCancelText,
                  { color: palette.inkSecondary },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
            <Text style={[styles.modalTitle, { color: palette.inkPrimary }]}>
              {editingCard ? 'Edit Affirmation' : 'New Affirmation'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveModal()}
              style={[
                styles.modalSaveBtn,
                { backgroundColor: palette.emerald },
              ]}
            >
              <Text style={styles.modalSaveText}>Save</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {!editingCard ? (
              <View style={styles.sectionBlock}>
                <Text
                  style={[styles.sectionLabel, { color: palette.inkSecondary }]}
                >
                  Starter prompts
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.starterRow}
                >
                  {starterPrompts.map((prompt) => (
                    <Pressable
                      key={prompt.id}
                      accessibilityRole="button"
                      onPress={() => {
                        setDraftText(prompt.textContent);
                        setDraftTriggerTag(prompt.triggerTag);
                      }}
                      style={[
                        styles.starterChip,
                        {
                          backgroundColor: palette.card,
                          borderColor: palette.parchment,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.starterChipText,
                          { color: palette.inkPrimary },
                        ]}
                      >
                        {prompt.title}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.sectionBlock}>
              <Text
                style={[styles.sectionLabel, { color: palette.inkSecondary }]}
              >
                Note to future-you
              </Text>
              <TextInput
                value={draftText}
                onChangeText={setDraftText}
                multiline
                numberOfLines={4}
                placeholder="Write a clear, honest reminder for when an urge hits..."
                placeholderTextColor={palette.inkSecondary}
                style={[
                  styles.editorInput,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.parchment,
                    color: palette.inkPrimary,
                  },
                ]}
              />
            </View>

            {habits.length > 0 ? (
              <View style={styles.sectionBlock}>
                <Text
                  style={[
                    styles.sectionLabel,
                    { color: palette.inkSecondary },
                  ]}
                >
                  Habit track
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pillRow}
                >
                  <Pressable
                    onPress={() => setDraftHabitId(null)}
                    style={[
                      styles.choicePill,
                      {
                        backgroundColor:
                          draftHabitId === null
                            ? palette.shieldIndigo
                            : palette.card,
                        borderColor: palette.parchment,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          draftHabitId === null
                            ? '#FFFDF8'
                            : palette.inkPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      All Tracks
                    </Text>
                  </Pressable>
                  {habits.map((h) => {
                    const selected = draftHabitId === h.id;
                    return (
                      <Pressable
                        key={h.id}
                        onPress={() => setDraftHabitId(h.id)}
                        style={[
                          styles.choicePill,
                          {
                            backgroundColor: selected
                              ? palette.shieldIndigo
                              : palette.card,
                            borderColor: palette.parchment,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: selected ? '#FFFDF8' : palette.inkPrimary,
                            fontSize: 12,
                            fontWeight: '600',
                          }}
                        >
                          {h.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.sectionBlock}>
              <Text
                style={[styles.sectionLabel, { color: palette.inkSecondary }]}
              >
                Trigger tag
              </Text>
              <View style={styles.tagWrap}>
                {TRIGGER_TAGS.map((tag) => {
                  const selected = draftTriggerTag === tag;
                  return (
                    <Pressable
                      key={tag}
                      onPress={() =>
                        setDraftTriggerTag(selected ? null : tag)
                      }
                      style={[
                        styles.choicePill,
                        {
                          backgroundColor: selected
                            ? palette.terracotta
                            : palette.card,
                          borderColor: selected
                            ? palette.terracotta
                            : palette.parchment,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? '#FFFDF8' : palette.inkPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        #{TRIGGER_TAG_LABELS[tag]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <View style={styles.inlineToggleHeader}>
                <Text
                  style={[
                    styles.sectionLabel,
                    { color: palette.inkSecondary },
                  ]}
                >
                  Finger Doodle
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowDoodlePad((prev) => !prev)}
                  style={[
                    styles.smallOutlineBtn,
                    {
                      borderColor: palette.parchment,
                      backgroundColor: palette.card,
                    },
                  ]}
                >
                  <Palette size={14} color={palette.inkPrimary} />
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {showDoodlePad ? 'Hide Pad' : 'Draw Doodle'}
                  </Text>
                </Pressable>
              </View>
              {showDoodlePad ? (
                <FingerDoodlePad
                  strokes={draftStrokes}
                  onChangeStrokes={setDraftStrokes}
                  palette={palette}
                />
              ) : null}
            </View>

            <View
              style={[
                styles.voiceSection,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.parchment,
                },
              ]}
            >
              <View style={styles.voiceSectionHeader}>
                <View>
                  <Text
                    style={[
                      styles.sectionLabel,
                      { color: palette.inkPrimary, marginBottom: 2 },
                    ]}
                  >
                    Self-Voice Memo (1s–60s)
                  </Text>
                  <Text
                    style={{ color: palette.inkSecondary, fontSize: 12 }}
                  >
                    Hearing your own calm voice interrupts autopilot urges.
                  </Text>
                </View>
              </View>

              {voiceAudio.audioError ? (
                <Text
                  style={[
                    styles.audioErrorText,
                    { color: palette.terracotta },
                  ]}
                >
                  {voiceAudio.audioError}
                </Text>
              ) : null}

              <View style={styles.voiceControlsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleToggleRecording()}
                  style={[
                    styles.recordBtn,
                    {
                      backgroundColor: voiceAudio.isRecording
                        ? palette.terracotta
                        : palette.shieldIndigo,
                    },
                  ]}
                >
                  {voiceAudio.isRecording ? (
                    <Square size={15} color="#FFFDF8" />
                  ) : (
                    <Mic size={15} color="#FFFDF8" />
                  )}
                  <Text style={styles.recordBtnText}>
                    {voiceAudio.isRecording
                      ? `Stop (${formatAudioDuration(voiceAudio.recordingDurationMs)})`
                      : draftAudioFileName
                        ? 'Re-record'
                        : 'Record Memo'}
                  </Text>
                </Pressable>

                {draftAudioFileName && !voiceAudio.isRecording ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        void voiceAudio.togglePlayback(
                          'draft_preview',
                          resolveAudioUri(draftAudioFileName)
                        )
                      }
                      style={[
                        styles.previewPlayBtn,
                        { backgroundColor: palette.emerald },
                      ]}
                    >
                      {voiceAudio.playingCardId === 'draft_preview' &&
                      voiceAudio.isPlaying ? (
                        <Pause size={14} color="#FFFDF8" />
                      ) : (
                        <Play size={14} color="#FFFDF8" />
                      )}
                      <Text style={styles.recordBtnText}>
                        {formatAudioDuration(draftAudioDurationMs)}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        voiceAudio.stopPlayback();
                        setDraftAudioFileName(null);
                        setDraftAudioDurationMs(0);
                        setDraftAudioSha256(null);
                      }}
                      style={[
                        styles.doodleActionBtn,
                        { backgroundColor: palette.parchment },
                      ]}
                    >
                      <Trash2 size={15} color={palette.terracotta} />
                    </Pressable>
                  </>
                ) : null}
              </View>
            </View>

            <View
              style={[
                styles.pinSwitchRow,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.parchment,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text
                  style={[
                    styles.pinSwitchTitle,
                    { color: palette.inkPrimary },
                  ]}
                >
                  Pin to SOS Urge Shield
                </Text>
                <Text
                  style={{ color: palette.inkSecondary, fontSize: 12 }}
                >
                  Surfaces at the top when you tap the SOS Shield ({pinnedCount}/
                  {MAX_SOS_PINNED_AFFIRMATIONS} pinned)
                </Text>
              </View>
              <Switch
                value={draftPinSos}
                onValueChange={setDraftPinSos}
                trackColor={{
                  false: palette.parchment,
                  true: palette.gold,
                }}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontFamily: TYPOGRAPHY_TOKENS.displayFamily,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
  },
  createBtnText: {
    color: '#FFFDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  filterChipsRow: {
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  triggerFilterRow: {
    gap: 6,
    paddingRight: 8,
  },
  triggerFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  triggerFilterText: {
    fontSize: 11,
    fontWeight: '600',
  },
  noticeBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 32,
    gap: 12,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  starterGrid: {
    gap: 10,
  },
  starterPromptCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  starterPromptTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  starterPromptBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pinToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  pinToggleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    padding: 6,
  },
  cardQuoteText: {
    fontFamily: TYPOGRAPHY_TOKENS.editorialFamily,
    fontSize: 16,
    lineHeight: 23,
  },
  doodlePreviewBox: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaPills: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  metaTagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  habitDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  voicePlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  voicePlayText: {
    color: '#FFFDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 14,
  },
  modalSaveText: {
    color: '#FFFDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  modalScroll: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  starterRow: {
    gap: 8,
  },
  starterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  starterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  editorInput: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 15,
    lineHeight: 22,
  },
  pillRow: {
    gap: 8,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choicePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  inlineToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  smallOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  doodlePadContainer: {
    gap: 10,
  },
  doodleToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  swatchDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  brushRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brushChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doodleActionBtn: {
    padding: 8,
    borderRadius: 10,
  },
  doodleCanvas: {
    width: '100%',
    aspectRatio: DOODLE_CANVAS_WIDTH / DOODLE_CANVAS_HEIGHT,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  doodleHintOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  doodleHintText: {
    fontSize: 13,
    textAlign: 'center',
  },
  voiceSection: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  voiceSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  audioErrorText: {
    fontSize: 12,
    lineHeight: 16,
  },
  voiceControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  previewPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  recordBtnText: {
    color: '#FFFDF8',
    fontSize: 13,
    fontWeight: '700',
  },
  pinSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  pinSwitchTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
});
