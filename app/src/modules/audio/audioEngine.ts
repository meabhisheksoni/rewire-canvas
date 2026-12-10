import type { Affirmation, CompanionMood } from '../core/types.ts';
import {
  BUILT_IN_PRESETS,
  DEFAULT_AFFIRMATION_INTERVAL_SEC,
  DEFAULT_FADE_OUT_SECONDS,
  getDefaultPresetForMode,
  getStemById,
  type AudioMixLayer,
  type FadeOutTimerMinutes,
  type SoundPreset,
  type SoundStudioMode,
} from './soundCatalog.ts';

export interface AudioPlayerHandle {
  setVolume(volume: number): void;
  setLoop(loop: boolean): void;
  play(): void;
  pause(): void;
  release(): void;
}

export interface AudioModeConfig {
  playsInSilentMode: boolean;
  shouldPlayInBackground: boolean;
  interruptionMode: 'duckOthers' | 'doNotMix' | 'mixWithOthers';
}

export interface AudioBackend {
  configureAudioMode(config: AudioModeConfig): Promise<void>;
  createPlayer(source: string, options: { loop: boolean }): AudioPlayerHandle;
}

export interface AffirmationVoiceCue {
  id: string;
  textContent: string;
  audioFileName: string | null;
  audioDurationMs: number;
}

export interface SoundStudioSnapshot {
  mode: SoundStudioMode;
  presetId: string;
  presetTitle: string;
  isPlaying: boolean;
  masterVolume: number;
  layers: AudioMixLayer[];
  timerMinutes: FadeOutTimerMinutes;
  remainingSeconds: number;
  fadeOutSeconds: number;
  fadeFactor: number;
  isFadingOut: boolean;
  voiceLoopEnabled: boolean;
  affirmationIntervalSec: number;
  nextAffirmationInSec: number | null;
  activeAffirmation: AffirmationVoiceCue | null;
  isAffirmationPlaying: boolean;
  duckFactor: number;
  pipMood: CompanionMood;
  completedNaturallyCount: number;
}

export type SoundStudioListener = (snapshot: SoundStudioSnapshot) => void;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Computes linear fade-out multiplier (1.0 -> 0.0) across the final `fadeOutSeconds`
 * of an active countdown timer.
 */
export function calculateFadeFactor(
  remainingSeconds: number,
  fadeOutSeconds: number
): number {
  if (remainingSeconds <= 0) return 0;
  if (fadeOutSeconds <= 0 || remainingSeconds >= fadeOutSeconds) return 1;
  return clamp01(remainingSeconds / fadeOutSeconds);
}

/**
 * Computes the effective output volume [0..1] for an individual stem layer.
 */
export function computeLayerOutputVolume(params: {
  layerVolume: number;
  layerEnabled: boolean;
  masterVolume: number;
  fadeFactor: number;
  duckFactor: number;
}): number {
  if (!params.layerEnabled) return 0;
  return clamp01(
    clamp01(params.layerVolume) *
      clamp01(params.masterVolume) *
      clamp01(params.fadeFactor) *
      clamp01(params.duckFactor)
  );
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Lightweight in-memory AudioBackend for deterministic unit testing and non-native environments.
 */
export class InMemoryAudioBackend implements AudioBackend {
  public audioModeCalls: AudioModeConfig[] = [];
  public players = new Map<
    string,
    {
      source: string;
      loop: boolean;
      volume: number;
      playing: boolean;
      released: boolean;
      playCount: number;
      pauseCount: number;
    }
  >();
  private counter = 0;

  async configureAudioMode(config: AudioModeConfig): Promise<void> {
    this.audioModeCalls.push({ ...config });
  }

  createPlayer(source: string, options: { loop: boolean }): AudioPlayerHandle {
    this.counter += 1;
    const key = `${this.counter}:${source}`;
    const state = {
      source,
      loop: options.loop,
      volume: 1,
      playing: false,
      released: false,
      playCount: 0,
      pauseCount: 0,
    };
    this.players.set(key, state);

    return {
      setVolume: (volume: number) => {
        if (!state.released) {
          state.volume = clamp01(volume);
        }
      },
      setLoop: (loop: boolean) => {
        if (!state.released) {
          state.loop = loop;
        }
      },
      play: () => {
        if (!state.released) {
          state.playing = true;
          state.playCount += 1;
        }
      },
      pause: () => {
        if (!state.released) {
          state.playing = false;
          state.pauseCount += 1;
        }
      },
      release: () => {
        state.playing = false;
        state.released = true;
      },
    };
  }
}

/**
 * Creates a live `AudioBackend` backed by `expo-audio`.
 * Lazy-loaded via require so pure TypeScript tests execute cleanly under `node --test`.
 */
export function createExpoAudioBackend(
  resolveSource?: (assetPathOrUri: string) => string | number
): AudioBackend {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const expoAudio = require('expo-audio') as typeof import('expo-audio');

  return {
    async configureAudioMode(config: AudioModeConfig): Promise<void> {
      await expoAudio.setAudioModeAsync({
        playsInSilentMode: config.playsInSilentMode,
        shouldPlayInBackground: config.shouldPlayInBackground,
        interruptionMode: config.interruptionMode,
      });
    },
    createPlayer(source: string, options: { loop: boolean }): AudioPlayerHandle {
      const resolved = resolveSource ? resolveSource(source) : source;
      const player = expoAudio.createAudioPlayer(resolved, {
        updateInterval: 500,
        keepAudioSessionActive: true,
      });
      player.loop = options.loop;
      return {
        setVolume: (volume: number) => {
          player.volume = clamp01(volume);
        },
        setLoop: (loop: boolean) => {
          player.loop = loop;
        },
        play: () => {
          player.play();
        },
        pause: () => {
          player.pause();
        },
        release: () => {
          player.remove();
        },
      };
    },
  };
}

const AMBIENT_DUCK_FACTOR = 0.35;
const DEFAULT_AFFIRMATION_CUE_SEC = 4;

export interface SoundStudioEngineOptions {
  backend?: AudioBackend;
  initialPreset?: SoundPreset;
  affirmations?: readonly (Affirmation | AffirmationVoiceCue)[];
  duckAmbientDuringAffirmation?: boolean;
  affirmationAudioBaseUri?: string;
}

/**
 * Pure-TypeScript multi-layer audio studio controller with:
 * - Multi-stem live mixing & mute/unmute without restarting tracks
 * - Sleep countdown timer with smooth linear fade-out to 0.0
 * - Affirmation interval interleaving & ambient ducking
 * - Injectable AudioBackend (InMemoryAudioBackend in Node tests, ExpoAudioBackend in RN)
 */
export class SoundStudioEngine {
  private readonly backend: AudioBackend;
  private readonly duckAmbientDuringAffirmation: boolean;
  private readonly affirmationAudioBaseUri: string;

  private mode: SoundStudioMode;
  private presetId: string;
  private presetTitle: string;
  private isPlaying = false;
  private masterVolume = 1;
  private layers: AudioMixLayer[];
  private timerMinutes: FadeOutTimerMinutes;
  private remainingSeconds: number;
  private fadeOutSeconds: number;
  private voiceLoopEnabled: boolean;
  private affirmationIntervalSec: number;
  private nextAffirmationInSec: number | null = null;
  private activeAffirmation: AffirmationVoiceCue | null = null;
  private affirmationRemainingSec = 0;
  private affirmationCursor = 0;
  private affirmations: AffirmationVoiceCue[] = [];
  private completedNaturallyCount = 0;
  private disposed = false;

  private stemPlayers = new Map<string, AudioPlayerHandle>();
  private voicePlayer: AudioPlayerHandle | null = null;
  private voicePlayerSource: string | null = null;
  private tickerId: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<SoundStudioListener>();

  constructor(options: SoundStudioEngineOptions = {}) {
    this.backend = options.backend ?? new InMemoryAudioBackend();
    this.duckAmbientDuringAffirmation =
      options.duckAmbientDuringAffirmation ?? true;
    this.affirmationAudioBaseUri = options.affirmationAudioBaseUri ?? '';

    const preset = options.initialPreset ?? BUILT_IN_PRESETS[0];
    this.mode = preset.mode;
    this.presetId = preset.id;
    this.presetTitle = preset.title;
    this.layers = preset.layers.map((layer) => ({ ...layer }));
    this.timerMinutes = preset.defaultTimerMinutes;
    this.remainingSeconds =
      preset.defaultTimerMinutes > 0 ? preset.defaultTimerMinutes * 60 : 0;
    this.fadeOutSeconds = preset.fadeOutSeconds ?? DEFAULT_FADE_OUT_SECONDS;
    this.voiceLoopEnabled = preset.enableVoiceLoop;
    this.affirmationIntervalSec =
      preset.affirmationIntervalSec || DEFAULT_AFFIRMATION_INTERVAL_SEC;

    if (options.affirmations) {
      this.setAffirmations(options.affirmations);
    }
  }

  subscribe(listener: SoundStudioListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  getSnapshot(): SoundStudioSnapshot {
    const fadeFactor =
      this.timerMinutes > 0
        ? calculateFadeFactor(this.remainingSeconds, this.fadeOutSeconds)
        : 1;
    const isFadingOut =
      this.isPlaying &&
      this.timerMinutes > 0 &&
      this.remainingSeconds > 0 &&
      this.remainingSeconds < this.fadeOutSeconds;
    const isAffirmationPlaying = this.affirmationRemainingSec > 0;
    const duckFactor =
      isAffirmationPlaying && this.duckAmbientDuringAffirmation
        ? AMBIENT_DUCK_FACTOR
        : 1;
    const pipMood: CompanionMood =
      this.isPlaying && this.timerMinutes > 0 && this.remainingSeconds > 0
        ? 'sleeping'
        : 'calm';

    return {
      mode: this.mode,
      presetId: this.presetId,
      presetTitle: this.presetTitle,
      isPlaying: this.isPlaying,
      masterVolume: this.masterVolume,
      layers: this.layers.map((l) => ({ ...l })),
      timerMinutes: this.timerMinutes,
      remainingSeconds: this.remainingSeconds,
      fadeOutSeconds: this.fadeOutSeconds,
      fadeFactor,
      isFadingOut,
      voiceLoopEnabled: this.voiceLoopEnabled,
      affirmationIntervalSec: this.affirmationIntervalSec,
      nextAffirmationInSec: this.nextAffirmationInSec,
      activeAffirmation: this.activeAffirmation
        ? { ...this.activeAffirmation }
        : null,
      isAffirmationPlaying,
      duckFactor,
      pipMood,
      completedNaturallyCount: this.completedNaturallyCount,
    };
  }

  setAffirmations(
    items: readonly (Affirmation | AffirmationVoiceCue)[]
  ): void {
    this.affirmations = items
      .filter((item) => !('deletedAt' in item && item.deletedAt !== null))
      .map((item) => ({
        id: item.id,
        textContent: item.textContent,
        audioFileName: item.audioFileName,
        audioDurationMs: item.audioDurationMs,
      }));
    if (this.affirmationCursor >= this.affirmations.length) {
      this.affirmationCursor = 0;
    }
    this.emit();
  }

  setMode(mode: SoundStudioMode): void {
    if (this.mode === mode) return;
    const preset = getDefaultPresetForMode(mode);
    this.loadPreset(preset);
  }

  loadPreset(preset: SoundPreset): void {
    this.assertNotDisposed();
    const wasPlaying = this.isPlaying;
    if (wasPlaying) {
      this.pause();
    }
    this.releaseUnusedStemPlayers(new Set(preset.layers.map((l) => l.stemId)));

    this.mode = preset.mode;
    this.presetId = preset.id;
    this.presetTitle = preset.title;
    this.layers = preset.layers.map((layer) => ({ ...layer }));
    this.timerMinutes = preset.defaultTimerMinutes;
    this.remainingSeconds =
      preset.defaultTimerMinutes > 0 ? preset.defaultTimerMinutes * 60 : 0;
    this.fadeOutSeconds = preset.fadeOutSeconds;
    this.voiceLoopEnabled = preset.enableVoiceLoop;
    this.affirmationIntervalSec = preset.affirmationIntervalSec;
    this.resetAffirmationSchedule();
    this.syncStemVolumes();
    this.emit();
  }

  setTimerMinutes(minutes: FadeOutTimerMinutes): void {
    this.assertNotDisposed();
    this.timerMinutes = minutes;
    this.remainingSeconds = minutes > 0 ? minutes * 60 : 0;
    this.syncStemVolumes();
    this.emit();
  }

  setFadeOutSeconds(seconds: number): void {
    this.fadeOutSeconds = Math.max(0, Math.round(seconds));
    this.syncStemVolumes();
    this.emit();
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = clamp01(volume);
    this.syncStemVolumes();
    this.emit();
  }

  setLayerVolume(stemId: string, volume: number): void {
    this.assertNotDisposed();
    const nextVolume = clamp01(volume);
    const existing = this.layers.find((l) => l.stemId === stemId);
    if (existing) {
      existing.volume = nextVolume;
    } else {
      this.layers.push({ stemId, volume: nextVolume, enabled: true });
    }
    this.syncStemVolumes();
    this.emit();
  }

  setLayerEnabled(stemId: string, enabled: boolean): void {
    this.assertNotDisposed();
    const existing = this.layers.find((l) => l.stemId === stemId);
    if (existing) {
      existing.enabled = enabled;
    } else {
      const def = getStemById(stemId);
      this.layers.push({
        stemId,
        volume: def?.defaultVolume ?? 0.5,
        enabled,
      });
    }

    if (this.isPlaying) {
      const player = this.ensureStemPlayer(stemId);
      if (enabled) {
        this.syncStemVolumes();
        player.play();
      } else {
        player.setVolume(0);
        player.pause();
      }
    } else {
      this.syncStemVolumes();
    }
    this.emit();
  }

  toggleLayerMute(stemId: string): boolean {
    const existing = this.layers.find((l) => l.stemId === stemId);
    const nextEnabled = existing ? !existing.enabled : true;
    this.setLayerEnabled(stemId, nextEnabled);
    return nextEnabled;
  }

  setVoiceLoopEnabled(enabled: boolean): void {
    this.voiceLoopEnabled = enabled;
    if (!enabled) {
      this.stopVoiceCue();
      this.nextAffirmationInSec = null;
    } else if (this.isPlaying && this.nextAffirmationInSec === null) {
      this.nextAffirmationInSec = this.affirmationIntervalSec;
    }
    this.syncStemVolumes();
    this.emit();
  }

  setAffirmationIntervalSec(seconds: number): void {
    this.affirmationIntervalSec = Math.max(5, Math.round(seconds));
    if (this.voiceLoopEnabled && this.isPlaying) {
      this.nextAffirmationInSec = this.affirmationIntervalSec;
    }
    this.emit();
  }

  async play(): Promise<void> {
    this.assertNotDisposed();
    await this.backend.configureAudioMode({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'duckOthers',
    });

    if (this.timerMinutes > 0 && this.remainingSeconds <= 0) {
      this.remainingSeconds = this.timerMinutes * 60;
    }

    this.isPlaying = true;
    for (const layer of this.layers) {
      const player = this.ensureStemPlayer(layer.stemId);
      if (layer.enabled) {
        player.play();
      }
    }
    if (this.voiceLoopEnabled && this.nextAffirmationInSec === null) {
      this.nextAffirmationInSec = this.affirmationIntervalSec;
    }
    this.syncStemVolumes();
    this.emit();
  }

  pause(): void {
    if (this.disposed) return;
    this.isPlaying = false;
    for (const player of this.stemPlayers.values()) {
      player.pause();
    }
    this.stopVoiceCue();
    this.stopTicker();
    this.emit();
  }

  stop(): void {
    if (this.disposed) return;
    this.isPlaying = false;
    for (const player of this.stemPlayers.values()) {
      player.pause();
    }
    this.stopVoiceCue();
    this.stopTicker();
    this.remainingSeconds =
      this.timerMinutes > 0 ? this.timerMinutes * 60 : 0;
    this.resetAffirmationSchedule();
    this.syncStemVolumes();
    this.emit();
  }

  /**
   * Starts a 1-second wall-clock interval ticker for live React Native UI usage.
   */
  startTicker(intervalMs = 1000): void {
    this.stopTicker();
    this.tickerId = setInterval(() => {
      this.tick(intervalMs / 1000);
    }, intervalMs);
  }

  stopTicker(): void {
    if (this.tickerId !== null) {
      clearInterval(this.tickerId);
      this.tickerId = null;
    }
  }

  /**
   * Advances playback timers by `elapsedSec`.
   * Purely deterministic so unit tests can fast-forward 45-minute fade-out curves and
   * affirmation interleaving without waiting on real wall-clock timers.
   */
  tick(elapsedSec: number): void {
    if (this.disposed || !this.isPlaying || elapsedSec <= 0) {
      return;
    }

    // 1. Sleep countdown & fade-out ramp
    if (this.timerMinutes > 0) {
      this.remainingSeconds = Math.max(0, this.remainingSeconds - elapsedSec);
      if (this.remainingSeconds <= 0) {
        this.syncStemVolumes();
        this.isPlaying = false;
        for (const player of this.stemPlayers.values()) {
          player.setVolume(0);
          player.pause();
        }
        this.stopVoiceCue();
        this.stopTicker();
        this.completedNaturallyCount += 1;
        this.emit();
        return;
      }
    }

    // 2. Affirmation interval interleaving
    if (this.voiceLoopEnabled && this.affirmations.length > 0) {
      if (this.affirmationRemainingSec > 0) {
        this.affirmationRemainingSec = Math.max(
          0,
          this.affirmationRemainingSec - elapsedSec
        );
        if (this.affirmationRemainingSec <= 0) {
          this.stopVoiceCue();
          this.nextAffirmationInSec = this.affirmationIntervalSec;
        }
      } else {
        const currentWait =
          this.nextAffirmationInSec ?? this.affirmationIntervalSec;
        const nextWait = currentWait - elapsedSec;
        if (nextWait <= 0) {
          this.triggerNextAffirmation();
        } else {
          this.nextAffirmationInSec = nextWait;
        }
      }
    }

    this.syncStemVolumes();
    this.emit();
  }

  triggerNextAffirmation(): AffirmationVoiceCue | null {
    if (this.affirmations.length === 0) {
      return null;
    }
    const cue = this.affirmations[this.affirmationCursor % this.affirmations.length];
    this.affirmationCursor =
      (this.affirmationCursor + 1) % this.affirmations.length;
    this.activeAffirmation = cue;
    this.affirmationRemainingSec =
      cue.audioDurationMs > 0
        ? Math.max(1, Math.ceil(cue.audioDurationMs / 1000))
        : DEFAULT_AFFIRMATION_CUE_SEC;
    this.nextAffirmationInSec = null;

    if (cue.audioFileName) {
      const source = `${this.affirmationAudioBaseUri}${cue.audioFileName}`;
      if (this.voicePlayer && this.voicePlayerSource !== source) {
        this.voicePlayer.release();
        this.voicePlayer = null;
      }
      if (!this.voicePlayer) {
        this.voicePlayer = this.backend.createPlayer(source, { loop: false });
        this.voicePlayerSource = source;
      }
      const fadeFactor =
        this.timerMinutes > 0
          ? calculateFadeFactor(this.remainingSeconds, this.fadeOutSeconds)
          : 1;
      this.voicePlayer.setVolume(clamp01(this.masterVolume * fadeFactor));
      this.voicePlayer.play();
    }

    this.syncStemVolumes();
    this.emit();
    return cue;
  }

  getActiveLayerOutputVolume(stemId: string): number {
    const layer = this.layers.find((l) => l.stemId === stemId);
    if (!layer) return 0;
    const snap = this.getSnapshot();
    return computeLayerOutputVolume({
      layerVolume: layer.volume,
      layerEnabled: layer.enabled,
      masterVolume: this.masterVolume,
      fadeFactor: snap.fadeFactor,
      duckFactor: snap.duckFactor,
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.stopTicker();
    this.isPlaying = false;
    for (const player of this.stemPlayers.values()) {
      player.release();
    }
    this.stemPlayers.clear();
    if (this.voicePlayer) {
      this.voicePlayer.release();
      this.voicePlayer = null;
      this.voicePlayerSource = null;
    }
    this.listeners.clear();
    this.disposed = true;
  }

  private ensureStemPlayer(stemId: string): AudioPlayerHandle {
    let player = this.stemPlayers.get(stemId);
    if (!player) {
      const def = getStemById(stemId);
      const source = def?.assetRelativePath ?? `assets/audio/${stemId}.m4a`;
      player = this.backend.createPlayer(source, { loop: true });
      this.stemPlayers.set(stemId, player);
    }
    return player;
  }

  private releaseUnusedStemPlayers(keepIds: Set<string>): void {
    for (const [stemId, player] of this.stemPlayers.entries()) {
      if (!keepIds.has(stemId)) {
        player.release();
        this.stemPlayers.delete(stemId);
      }
    }
  }

  private syncStemVolumes(): void {
    const fadeFactor =
      this.timerMinutes > 0
        ? calculateFadeFactor(this.remainingSeconds, this.fadeOutSeconds)
        : 1;
    const duckFactor =
      this.affirmationRemainingSec > 0 && this.duckAmbientDuringAffirmation
        ? AMBIENT_DUCK_FACTOR
        : 1;

    for (const layer of this.layers) {
      const player = this.stemPlayers.get(layer.stemId);
      if (!player) continue;
      const vol = computeLayerOutputVolume({
        layerVolume: layer.volume,
        layerEnabled: layer.enabled,
        masterVolume: this.masterVolume,
        fadeFactor,
        duckFactor,
      });
      player.setVolume(vol);
    }

    if (this.voicePlayer && this.affirmationRemainingSec > 0) {
      this.voicePlayer.setVolume(clamp01(this.masterVolume * fadeFactor));
    }
  }

  private stopVoiceCue(): void {
    this.affirmationRemainingSec = 0;
    this.activeAffirmation = null;
    if (this.voicePlayer) {
      this.voicePlayer.pause();
    }
  }

  private resetAffirmationSchedule(): void {
    this.stopVoiceCue();
    this.nextAffirmationInSec = this.voiceLoopEnabled
      ? this.affirmationIntervalSec
      : null;
  }

  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('SoundStudioEngine has already been disposed.');
    }
  }
}
