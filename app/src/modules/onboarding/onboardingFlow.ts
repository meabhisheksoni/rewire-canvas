/**
 * 4-Step Zero-Account Onboarding State Machine (Pure TypeScript)
 *
 * Step 1: Privacy Promise (zero account, zero server, SQLCipher + optional Drive appDataFolder)
 * Step 2: Pick Rewire Tracks (`porn | procrastination | smoking | custom`)
 * Step 3: Name Pip Companion
 * Step 4: Write First SOS Affirmation (pinned immediately to SOS Urge Shield)
 */

import type { FastStore } from '../../db/fastStore.ts';
import type { HabitRepository } from '../../db/repository.ts';
import { DAYLIGHT_TOKENS } from '../../theme/tokens.ts';
import type {
  Affirmation,
  CompanionState,
  Habit,
  HabitCategory,
} from '../core/types.ts';

export type OnboardingStepNumber = 1 | 2 | 3 | 4;

export type OnboardingStepId =
  | 'privacy_promise'
  | 'pick_tracks'
  | 'name_companion'
  | 'first_affirmation';

export interface OnboardingStepMeta {
  step: OnboardingStepNumber;
  id: OnboardingStepId;
  title: string;
  subtitle: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  {
    step: 1,
    id: 'privacy_promise',
    title: 'Your Private Studio',
    subtitle: 'Your mind. Your canvas. Zero servers.',
  },
  {
    step: 2,
    id: 'pick_tracks',
    title: 'Choose Your Paint Jars',
    subtitle: 'Pick one or more habits you are rewiring.',
  },
  {
    step: 3,
    id: 'name_companion',
    title: 'Meet Your Studio Buddy',
    subtitle: 'A guilt-free brush-fox who paints beside you.',
  },
  {
    step: 4,
    id: 'first_affirmation',
    title: 'One Note to Future-You',
    subtitle: 'Shown first whenever an urge wave hits.',
  },
] as const;

export interface PrivacyCharterBullet {
  id: string;
  title: string;
  body: string;
}

export const PRIVACY_CHARTER_BULLETS: readonly PrivacyCharterBullet[] = [
  {
    id: 'local_sqlcipher',
    title: 'Locked on Your Phone, Not Our Cloud',
    body: 'Every Tick, Cross, trigger note, doodle, and voice memo stays inside an encrypted SQLCipher database on your device. We run zero developer servers.',
  },
  {
    id: 'personal_drive',
    title: 'Backup Only to Your Own Google Drive',
    body: 'If you enable backup, your phone encrypts your snapshot (AES-256-GCM) before saving it to your hidden Google Drive appDataFolder.',
  },
  {
    id: 'zero_trackers',
    title: 'Zero Trackers, Zero Ads, Zero Creepiness',
    body: 'No ad networks, no behavioral analytics SDKs, and no email or password sign-up wall.',
  },
  {
    id: 'discreet_nuke',
    title: 'Discreet by Design & Deletable in One Tap',
    body: 'Enable Biometric/PIN Lock, use a discreet icon, or wipe your local database and Drive backup anytime with one tap.',
  },
] as const;

export interface TrackPresetDefinition {
  id: string;
  category: Exclude<HabitCategory, 'custom'>;
  title: string;
  description: string;
  colorHex: string;
  iconKey: string;
  starterAffirmation: string;
}

export const REWIRE_TRACK_PRESETS: readonly TrackPresetDefinition[] = [
  {
    id: 'preset_no_porn',
    category: 'porn',
    title: 'No Porn',
    description: 'Break late-night dopamine loops & reclaim clarity.',
    colorHex: DAYLIGHT_TOKENS.pigment.indigo,
    iconKey: 'shield',
    starterAffirmation:
      'Five minutes of autopilot steals tomorrow morning. Step away and breathe.',
  },
  {
    id: 'preset_anti_procrastination',
    category: 'procrastination',
    title: 'Anti-Procrastination',
    description: 'Replace avoidance paralysis with calm 5-minute starts.',
    colorHex: DAYLIGHT_TOKENS.pigment.gold,
    iconKey: 'zap',
    starterAffirmation:
      'Start messy for five minutes. Motion dissolves avoidance.',
  },
  {
    id: 'preset_smoke_free',
    category: 'smoking',
    title: 'Smoke-Free',
    description: 'Surf 3-minute physical cravings with steady breath.',
    colorHex: DAYLIGHT_TOKENS.pigment.emerald,
    iconKey: 'leaf',
    starterAffirmation:
      'This craving peaks and passes in 90 seconds. My lungs deserve clean air.',
  },
] as const;

export const CUSTOM_TRACK_PALETTE: readonly string[] = [
  DAYLIGHT_TOKENS.pigment.terracotta,
  DAYLIGHT_TOKENS.pigment.lavender,
  DAYLIGHT_TOKENS.pigment.sage,
  DAYLIGHT_TOKENS.pigment.indigo,
] as const;

export interface OnboardingState {
  currentStep: OnboardingStepNumber;
  privacyAccepted: boolean;
  selectedPresets: Exclude<HabitCategory, 'custom'>[];
  customTrackEnabled: boolean;
  customTrackTitle: string;
  customTrackColorHex: string;
  companionName: string;
  firstAffirmationText: string;
  completed: boolean;
}

export interface StepValidationResult {
  valid: boolean;
  error: string | null;
}

export interface OnboardingCompletionPayload {
  habits: Habit[];
  companionState: CompanionState;
  initialAffirmation: Affirmation;
  onboardingCompleted: true;
}

export function createInitialOnboardingState(): OnboardingState {
  return {
    currentStep: 1,
    privacyAccepted: true,
    selectedPresets: ['porn'],
    customTrackEnabled: false,
    customTrackTitle: '',
    customTrackColorHex: DAYLIGHT_TOKENS.pigment.terracotta,
    companionName: 'Pip',
    firstAffirmationText: '',
    completed: false,
  };
}

export function getStepMeta(step: OnboardingStepNumber): OnboardingStepMeta {
  return ONBOARDING_STEPS[step - 1];
}

export function setPrivacyAccepted(
  state: OnboardingState,
  accepted: boolean
): OnboardingState {
  return { ...state, privacyAccepted: accepted };
}

export function togglePresetTrack(
  state: OnboardingState,
  category: Exclude<HabitCategory, 'custom'>
): OnboardingState {
  const exists = state.selectedPresets.includes(category);
  const selectedPresets = exists
    ? state.selectedPresets.filter((item) => item !== category)
    : [...state.selectedPresets, category];
  return { ...state, selectedPresets };
}

export function configureCustomTrack(
  state: OnboardingState,
  input: {
    enabled?: boolean;
    title?: string;
    colorHex?: string;
  }
): OnboardingState {
  return {
    ...state,
    customTrackEnabled: input.enabled ?? state.customTrackEnabled,
    customTrackTitle: input.title ?? state.customTrackTitle,
    customTrackColorHex: input.colorHex ?? state.customTrackColorHex,
  };
}

export function setCompanionName(
  state: OnboardingState,
  companionName: string
): OnboardingState {
  return { ...state, companionName };
}

export function setFirstAffirmationText(
  state: OnboardingState,
  firstAffirmationText: string
): OnboardingState {
  return { ...state, firstAffirmationText };
}

export function getSuggestedAffirmations(
  state: OnboardingState
): string[] {
  const suggestions: string[] = [];
  for (const cat of state.selectedPresets) {
    const preset = REWIRE_TRACK_PRESETS.find((p) => p.category === cat);
    if (preset) suggestions.push(preset.starterAffirmation);
  }
  suggestions.push(
    'I deserve clear mornings, calm focus, and zero regret.'
  );
  return Array.from(new Set(suggestions));
}

export function validateOnboardingStep(
  state: OnboardingState,
  step: OnboardingStepNumber = state.currentStep
): StepValidationResult {
  if (step === 1) {
    if (!state.privacyAccepted) {
      return {
        valid: false,
        error: 'Please review and acknowledge the Zero-Server Privacy Promise.',
      };
    }
    return { valid: true, error: null };
  }

  if (step === 2) {
    const hasPreset = state.selectedPresets.length > 0;
    const customTrimmed = state.customTrackTitle.trim();
    if (!hasPreset && !state.customTrackEnabled) {
      return {
        valid: false,
        error: 'Select at least one habit track (or add a custom track).',
      };
    }
    if (state.customTrackEnabled && customTrimmed.length < 2) {
      return {
        valid: false,
        error: 'Enter a custom habit title (at least 2 characters).',
      };
    }
    if (state.customTrackEnabled && customTrimmed.length > 40) {
      return {
        valid: false,
        error: 'Custom habit title must be 40 characters or fewer.',
      };
    }
    return { valid: true, error: null };
  }

  if (step === 3) {
    const trimmed = state.companionName.trim();
    if (trimmed.length === 0) {
      return {
        valid: false,
        error: 'Give your studio companion a name (default: Pip).',
      };
    }
    if (trimmed.length > 24) {
      return {
        valid: false,
        error: 'Companion name must be 24 characters or fewer.',
      };
    }
    return { valid: true, error: null };
  }

  const affirmationTrimmed = state.firstAffirmationText.trim();
  if (affirmationTrimmed.length < 3) {
    return {
      valid: false,
      error: 'Write a short personal affirmation (at least 3 characters) for your SOS Shield.',
    };
  }
  if (affirmationTrimmed.length > 280) {
    return {
      valid: false,
      error: 'Keep your starter affirmation under 280 characters.',
    };
  }
  return { valid: true, error: null };
}

export function goToNextOnboardingStep(state: OnboardingState): {
  state: OnboardingState;
  error: string | null;
} {
  const validation = validateOnboardingStep(state, state.currentStep);
  if (!validation.valid) {
    return { state, error: validation.error };
  }
  if (state.currentStep === 4) {
    return { state: { ...state, completed: true }, error: null };
  }
  return {
    state: {
      ...state,
      currentStep: (state.currentStep + 1) as OnboardingStepNumber,
    },
    error: null,
  };
}

export function goToPreviousOnboardingStep(
  state: OnboardingState
): OnboardingState {
  if (state.currentStep <= 1) return state;
  return {
    ...state,
    currentStep: (state.currentStep - 1) as OnboardingStepNumber,
    completed: false,
  };
}

function slugifyTrackId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug.length > 0 ? `custom_${slug}` : 'custom_habit';
}

export function finalizeOnboarding(
  state: OnboardingState,
  now = Date.now()
): OnboardingCompletionPayload {
  for (const step of [1, 2, 3, 4] as const) {
    const check = validateOnboardingStep(state, step);
    if (!check.valid) {
      throw new Error(`Onboarding step ${step} invalid: ${check.error}`);
    }
  }

  const habits: Habit[] = [];
  let offset = 0;

  for (const category of state.selectedPresets) {
    const preset = REWIRE_TRACK_PRESETS.find((p) => p.category === category);
    if (!preset) continue;
    habits.push({
      id: preset.id,
      title: preset.title,
      category: preset.category,
      colorHex: preset.colorHex,
      iconKey: preset.iconKey,
      targetDays: 90,
      isArchived: false,
      revision: 1,
      updatedAt: now + offset,
      deletedAt: null,
    });
    offset += 1;
  }

  if (state.customTrackEnabled) {
    const cleanTitle = state.customTrackTitle.trim();
    habits.push({
      id: slugifyTrackId(cleanTitle),
      title: cleanTitle,
      category: 'custom',
      colorHex: state.customTrackColorHex || DAYLIGHT_TOKENS.pigment.terracotta,
      iconKey: 'brush',
      targetDays: 90,
      isArchived: false,
      revision: 1,
      updatedAt: now + offset,
      deletedAt: null,
    });
  }

  const companionState: CompanionState = {
    id: 'primary',
    petName: state.companionName.trim(),
    species: 'fox_brush',
    xp: 0,
    moodState: 'calm',
    unlockedBrushes: ['charcoal', 'sage_ink'],
    canvasSeed: 42,
    revision: 1,
    updatedAt: now,
  };

  const initialAffirmation: Affirmation = {
    id: `aff_seed_${now}`,
    habitId: habits[0]?.id ?? null,
    textContent: state.firstAffirmationText.trim(),
    audioFileName: null,
    audioDurationMs: 0,
    isPinnedForSos: true,
    playCount: 0,
    revision: 1,
    updatedAt: now,
    deletedAt: null,
  };

  return {
    habits,
    companionState,
    initialAffirmation,
    onboardingCompleted: true,
  };
}

export async function commitOnboardingToRepository(
  state: OnboardingState,
  repo: HabitRepository,
  fastStore?: FastStore,
  now = Date.now()
): Promise<OnboardingCompletionPayload> {
  const payload = finalizeOnboarding(state, now);

  for (const habit of payload.habits) {
    await repo.upsertHabit(habit);
  }
  await repo.saveCompanionState(payload.companionState);
  await repo.upsertAffirmation(payload.initialAffirmation);
  fastStore?.setOnboardingComplete(true);

  return payload;
}
