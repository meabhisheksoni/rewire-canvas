import { DAYLIGHT_TOKENS } from '../../theme/tokens.ts';

export type SoundStudioMode = 'affirmation' | 'magical' | 'sleep';

export type FadeOutTimerMinutes = 0 | 15 | 25 | 45 | 60;

export const SLEEP_TIMER_PRESETS: readonly Exclude<FadeOutTimerMinutes, 0>[] = [
  15,
  25,
  45,
  60,
] as const;

export const DEFAULT_FADE_OUT_SECONDS = 30;
export const DEFAULT_AFFIRMATION_INTERVAL_SEC = 30;
export const AFFIRMATION_INTERVAL_PRESETS = [15, 30, 45, 60, 90] as const;

export type BuiltInStemId =
  | 'rain_paper'
  | 'hearth_fire'
  | 'night_crickets'
  | 'magical_chimes'
  | 'tibetan_drone'
  | 'brown_noise'
  | 'soft_piano_pad';

export interface SoundStemDefinition {
  id: BuiltInStemId;
  title: string;
  subtitle: string;
  modes: readonly SoundStudioMode[];
  assetRelativePath: string;
  durationSec: number;
  accentHex: string;
  defaultVolume: number;
}

export interface AudioMixLayer {
  stemId: BuiltInStemId | string;
  volume: number; // 0.0 .. 1.0
  enabled: boolean;
}

export interface SoundPreset {
  id: string;
  title: string;
  subtitle: string;
  mode: SoundStudioMode;
  layers: AudioMixLayer[];
  defaultTimerMinutes: FadeOutTimerMinutes;
  fadeOutSeconds: number;
  affirmationIntervalSec: number;
  enableVoiceLoop: boolean;
  isBuiltIn: boolean;
}

export const BUILT_IN_STEMS: readonly SoundStemDefinition[] = [
  {
    id: 'rain_paper',
    title: 'Paper Rain',
    subtitle: 'Soft rooftop rain on cotton sketchbook',
    modes: ['sleep', 'affirmation', 'magical'],
    assetRelativePath: 'assets/audio/rain_paper.m4a',
    durationSec: 32,
    accentHex: DAYLIGHT_TOKENS.pigment.indigo,
    defaultVolume: 0.65,
  },
  {
    id: 'hearth_fire',
    title: 'Studio Hearth',
    subtitle: 'Warm crackling cedarwood embers',
    modes: ['sleep', 'affirmation'],
    assetRelativePath: 'assets/audio/hearth_fire.m4a',
    durationSec: 28,
    accentHex: DAYLIGHT_TOKENS.pigment.terracotta,
    defaultVolume: 0.45,
  },
  {
    id: 'night_crickets',
    title: 'Twilight Crickets',
    subtitle: 'Distant summer garden dusk chorus',
    modes: ['sleep'],
    assetRelativePath: 'assets/audio/night_crickets.m4a',
    durationSec: 30,
    accentHex: DAYLIGHT_TOKENS.pigment.emerald,
    defaultVolume: 0.4,
  },
  {
    id: 'magical_chimes',
    title: 'Celesta Chimes',
    subtitle: 'Sparkling glass-bell focus resonance',
    modes: ['magical', 'affirmation'],
    assetRelativePath: 'assets/audio/magical_chimes.m4a',
    durationSec: 24,
    accentHex: DAYLIGHT_TOKENS.pigment.gold,
    defaultVolume: 0.55,
  },
  {
    id: 'tibetan_drone',
    title: 'Warm Bowl Drone',
    subtitle: 'Grounding harmonic bronze singing bowl',
    modes: ['magical', 'affirmation', 'sleep'],
    assetRelativePath: 'assets/audio/tibetan_drone.m4a',
    durationSec: 36,
    accentHex: DAYLIGHT_TOKENS.pigment.lavender,
    defaultVolume: 0.5,
  },
  {
    id: 'brown_noise',
    title: 'Velvet Brown Noise',
    subtitle: 'Deep low-pass blanket for racing thoughts',
    modes: ['sleep', 'magical'],
    assetRelativePath: 'assets/audio/brown_noise.m4a',
    durationSec: 30,
    accentHex: DAYLIGHT_TOKENS.pigment.sage,
    defaultVolume: 0.5,
  },
  {
    id: 'soft_piano_pad',
    title: 'Morning Felt Pad',
    subtitle: 'Gentle warm felt harmonics for self-voice',
    modes: ['affirmation', 'magical'],
    assetRelativePath: 'assets/audio/soft_piano_pad.m4a',
    durationSec: 34,
    accentHex: DAYLIGHT_TOKENS.pigment.gold,
    defaultVolume: 0.55,
  },
] as const;

export const BUILT_IN_PRESETS: readonly SoundPreset[] = [
  {
    id: 'preset_affirmation_morning',
    title: 'Morning Clarity',
    subtitle: 'Warm felt pad + spaced personal voice affirmations',
    mode: 'affirmation',
    layers: [
      { stemId: 'soft_piano_pad', volume: 0.55, enabled: true },
      { stemId: 'rain_paper', volume: 0.25, enabled: true },
      { stemId: 'magical_chimes', volume: 0.2, enabled: false },
    ],
    defaultTimerMinutes: 15,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 30,
    enableVoiceLoop: true,
    isBuiltIn: true,
  },
  {
    id: 'preset_affirmation_shield',
    title: 'Late-Night Anchor',
    subtitle: 'Grounding bowl drone + gentle voice reminders',
    mode: 'affirmation',
    layers: [
      { stemId: 'tibetan_drone', volume: 0.5, enabled: true },
      { stemId: 'hearth_fire', volume: 0.35, enabled: true },
      { stemId: 'brown_noise', volume: 0.2, enabled: false },
    ],
    defaultTimerMinutes: 15,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 20,
    enableVoiceLoop: true,
    isBuiltIn: true,
  },
  {
    id: 'preset_magical_focus',
    title: 'Focus Chime 25m',
    subtitle: 'Anti-procrastination studio sprint with Pip',
    mode: 'magical',
    layers: [
      { stemId: 'magical_chimes', volume: 0.55, enabled: true },
      { stemId: 'rain_paper', volume: 0.4, enabled: true },
      { stemId: 'tibetan_drone', volume: 0.25, enabled: true },
    ],
    defaultTimerMinutes: 25,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 60,
    enableVoiceLoop: false,
    isBuiltIn: true,
  },
  {
    id: 'preset_magical_sparkle',
    title: 'Atelier Flow',
    subtitle: 'Velvet brown noise + celesta overtones',
    mode: 'magical',
    layers: [
      { stemId: 'brown_noise', volume: 0.5, enabled: true },
      { stemId: 'magical_chimes', volume: 0.45, enabled: true },
      { stemId: 'soft_piano_pad', volume: 0.35, enabled: false },
    ],
    defaultTimerMinutes: 25,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 60,
    enableVoiceLoop: false,
    isBuiltIn: true,
  },
  {
    id: 'preset_sleep_deep',
    title: 'Deep Sleep 45m',
    subtitle: 'Rain on paper + hearth embers with 30s fade-out',
    mode: 'sleep',
    layers: [
      { stemId: 'rain_paper', volume: 0.65, enabled: true },
      { stemId: 'hearth_fire', volume: 0.45, enabled: true },
      { stemId: 'brown_noise', volume: 0.3, enabled: false },
    ],
    defaultTimerMinutes: 45,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 45,
    enableVoiceLoop: false,
    isBuiltIn: true,
  },
  {
    id: 'preset_sleep_midnight',
    title: 'Midnight Blanket 60m',
    subtitle: 'Velvet brown noise + twilight crickets',
    mode: 'sleep',
    layers: [
      { stemId: 'brown_noise', volume: 0.55, enabled: true },
      { stemId: 'night_crickets', volume: 0.4, enabled: true },
      { stemId: 'tibetan_drone', volume: 0.2, enabled: true },
    ],
    defaultTimerMinutes: 60,
    fadeOutSeconds: DEFAULT_FADE_OUT_SECONDS,
    affirmationIntervalSec: 45,
    enableVoiceLoop: false,
    isBuiltIn: true,
  },
] as const;

export function getStemById(id: string): SoundStemDefinition | undefined {
  return BUILT_IN_STEMS.find((stem) => stem.id === id);
}

export function getStemsForMode(mode: SoundStudioMode): SoundStemDefinition[] {
  return BUILT_IN_STEMS.filter((stem) => stem.modes.includes(mode));
}

export function getPresetsForMode(mode: SoundStudioMode): SoundPreset[] {
  return BUILT_IN_PRESETS.filter((preset) => preset.mode === mode);
}

export function getPresetById(id: string): SoundPreset | undefined {
  return BUILT_IN_PRESETS.find((preset) => preset.id === id);
}

export function getDefaultPresetForMode(mode: SoundStudioMode): SoundPreset {
  const match = BUILT_IN_PRESETS.find((preset) => preset.mode === mode);
  if (!match) {
    return BUILT_IN_PRESETS[0];
  }
  return clonePreset(match);
}

export function clonePreset(preset: SoundPreset): SoundPreset {
  return {
    ...preset,
    layers: preset.layers.map((layer) => ({ ...layer })),
  };
}
