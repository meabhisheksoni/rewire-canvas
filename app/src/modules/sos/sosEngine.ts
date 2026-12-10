import {
  PIGMENT_REWARDS,
  calculatePigmentDropsForSession,
} from '../core/resilience.ts';
import type {
  CompanionMood,
  TriggerTag,
  UrgeOutcome,
  UrgeSession,
  UrgeToolUsed,
} from '../core/types.ts';

export const PLASTICITY_WINDOW_DURATION_SEC = 60;
export const PAUSE_MIN_ELAPSED_SEC = 10;

export const BREATHING_CADENCE_SEC = {
  inhale: 4,
  hold: 4,
  exhale: 6,
  cycleTotal: 14,
} as const;

export const HEARTBEAT_BPM_RANGE = {
  startBpm: 60,
  endBpm: 48,
} as const;

export const SOS_SURFED_REWARD_DROPS = PIGMENT_REWARDS.URGE_SESSION_SURFED;

export type BreathPhase = 'inhale' | 'hold' | 'exhale';

export interface BreathCadenceSnapshot {
  phase: BreathPhase;
  phaseElapsedSec: number;
  phaseRemainingSec: number;
  phaseDurationSec: number;
  phaseProgress: number;
  cycleIndex: number;
  haloScale: number;
  label: string;
}

export interface HeartbeatPulseEvent {
  timeSec: number;
  bpm: number;
  intervalMs: number;
  phase: BreathPhase;
}

export type SosWindowStatus =
  | 'idle'
  | 'holding'
  | 'paused'
  | 'completed'
  | 'redirected'
  | 'relapsed';

export interface SosSessionState {
  sessionId: string;
  habitId: string | null;
  status: SosWindowStatus;
  elapsedSec: number;
  remainingSec: number;
  targetDurationSec: number;
  progress: number;
  breath: BreathCadenceSnapshot;
  currentBpm: number;
  hapticIntervalMs: number;
  triggerTag: TriggerTag | null;
  startedAt: number;
  updatedAt: number;
  companionMood: CompanionMood;
}

export interface SosCompletionResult {
  state: SosSessionState;
  urgeSession: UrgeSession;
  pigmentDropsAwarded: number;
  companionMood: CompanionMood;
  shouldPromptTriggerReflection: boolean;
}

const HALO_MIN_SCALE = 0.55;
const HALO_MAX_SCALE = 1.0;

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calculates the 4-4-6 breathing cadence phase (4s inhale -> 4s hold -> 6s exhale)
 * for any elapsed timestamp in seconds.
 */
export function calculateBreathPhase(elapsedSec: number): BreathCadenceSnapshot {
  const safeElapsed =
    Number.isFinite(elapsedSec) && elapsedSec > 0 ? elapsedSec : 0;
  const { inhale, hold, exhale, cycleTotal } = BREATHING_CADENCE_SEC;

  const cycleIndex = Math.floor(safeElapsed / cycleTotal);
  const inCycle = safeElapsed - cycleIndex * cycleTotal;

  if (inCycle < inhale) {
    const phaseProgress = clamp(inCycle / inhale, 0, 1);
    const haloScale = roundTo2(
      HALO_MIN_SCALE + (HALO_MAX_SCALE - HALO_MIN_SCALE) * phaseProgress
    );
    return {
      phase: 'inhale',
      phaseElapsedSec: roundTo2(inCycle),
      phaseRemainingSec: roundTo2(inhale - inCycle),
      phaseDurationSec: inhale,
      phaseProgress: roundTo2(phaseProgress),
      cycleIndex,
      haloScale,
      label: 'Inhale slowly',
    };
  }

  if (inCycle < inhale + hold) {
    const phaseElapsed = inCycle - inhale;
    const phaseProgress = clamp(phaseElapsed / hold, 0, 1);
    return {
      phase: 'hold',
      phaseElapsedSec: roundTo2(phaseElapsed),
      phaseRemainingSec: roundTo2(hold - phaseElapsed),
      phaseDurationSec: hold,
      phaseProgress: roundTo2(phaseProgress),
      cycleIndex,
      haloScale: HALO_MAX_SCALE,
      label: 'Hold gently',
    };
  }

  const phaseElapsed = inCycle - inhale - hold;
  const phaseProgress = clamp(phaseElapsed / exhale, 0, 1);
  const haloScale = roundTo2(
    HALO_MAX_SCALE - (HALO_MAX_SCALE - HALO_MIN_SCALE) * phaseProgress
  );
  return {
    phase: 'exhale',
    phaseElapsedSec: roundTo2(phaseElapsed),
    phaseRemainingSec: roundTo2(exhale - phaseElapsed),
    phaseDurationSec: exhale,
    phaseProgress: roundTo2(phaseProgress),
    cycleIndex,
    haloScale,
    label: 'Exhale out',
  };
}

/**
 * Linearly slows calming heartbeat cadence from 60 BPM at 0s down to 48 BPM at targetDurationSec.
 */
export function calculateHeartbeatBpm(
  elapsedSec: number,
  targetDurationSec = PLASTICITY_WINDOW_DURATION_SEC
): number {
  const safeTarget =
    Number.isFinite(targetDurationSec) && targetDurationSec > 0
      ? targetDurationSec
      : PLASTICITY_WINDOW_DURATION_SEC;
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const ratio = clamp(safeElapsed / safeTarget, 0, 1);
  const bpm =
    HEARTBEAT_BPM_RANGE.startBpm -
    (HEARTBEAT_BPM_RANGE.startBpm - HEARTBEAT_BPM_RANGE.endBpm) * ratio;
  return Math.round(bpm * 10) / 10;
}

export function calculateHapticIntervalMs(
  elapsedSec: number,
  targetDurationSec = PLASTICITY_WINDOW_DURATION_SEC
): number {
  const bpm = calculateHeartbeatBpm(elapsedSec, targetDurationSec);
  return Math.round(60_000 / bpm);
}

/**
 * Generates a deterministic schedule of heartbeat haptic pulses slowing from 60 -> 48 BPM
 * across the plasticity window.
 */
export function buildHeartbeatHapticSchedule(
  targetDurationSec = PLASTICITY_WINDOW_DURATION_SEC
): HeartbeatPulseEvent[] {
  const safeTarget =
    Number.isFinite(targetDurationSec) && targetDurationSec > 0
      ? targetDurationSec
      : PLASTICITY_WINDOW_DURATION_SEC;
  const events: HeartbeatPulseEvent[] = [];
  let cursorSec = 0;

  while (cursorSec <= safeTarget + 1e-6) {
    const bpm = calculateHeartbeatBpm(cursorSec, safeTarget);
    const intervalMs = Math.round(60_000 / bpm);
    const breath = calculateBreathPhase(cursorSec);
    events.push({
      timeSec: roundTo2(cursorSec),
      bpm,
      intervalMs,
      phase: breath.phase,
    });
    cursorSec += intervalMs / 1000;
  }

  return events;
}

export function createSosSessionState(
  options: {
    sessionId?: string;
    habitId?: string | null;
    triggerTag?: TriggerTag | null;
    targetDurationSec?: number;
    startedAt?: number;
  } = {}
): SosSessionState {
  const startedAt = options.startedAt ?? Date.now();
  const targetDurationSec =
    options.targetDurationSec && options.targetDurationSec > 0
      ? options.targetDurationSec
      : PLASTICITY_WINDOW_DURATION_SEC;
  const sessionId = options.sessionId ?? `sos_${startedAt}`;

  return {
    sessionId,
    habitId: options.habitId ?? null,
    status: 'idle',
    elapsedSec: 0,
    remainingSec: targetDurationSec,
    targetDurationSec,
    progress: 0,
    breath: calculateBreathPhase(0),
    currentBpm: calculateHeartbeatBpm(0, targetDurationSec),
    hapticIntervalMs: calculateHapticIntervalMs(0, targetDurationSec),
    triggerTag: options.triggerTag ?? null,
    startedAt,
    updatedAt: startedAt,
    companionMood: 'shielding',
  };
}

export function startHoldToSurf(
  state: SosSessionState,
  now = Date.now()
): SosSessionState {
  if (state.status === 'completed') {
    return state;
  }
  return {
    ...state,
    status: 'holding',
    updatedAt: now,
    companionMood: 'shielding',
  };
}

export function pauseHoldToSurf(
  state: SosSessionState,
  now = Date.now()
): SosSessionState {
  if (state.status !== 'holding') {
    return state;
  }
  return {
    ...state,
    status: 'paused',
    updatedAt: now,
  };
}

export function setSosTriggerTag(
  state: SosSessionState,
  triggerTag: TriggerTag | null,
  now = Date.now()
): SosSessionState {
  return {
    ...state,
    triggerTag,
    updatedAt: now,
  };
}

export function tickSosWindow(
  state: SosSessionState,
  deltaSec: number,
  now = Date.now()
): SosSessionState {
  if (state.status !== 'holding') {
    return state;
  }
  if (!Number.isFinite(deltaSec) || deltaSec <= 0) {
    return state;
  }

  const nextElapsed = clamp(
    roundTo2(state.elapsedSec + deltaSec),
    0,
    state.targetDurationSec
  );
  const remainingSec = roundTo2(
    Math.max(0, state.targetDurationSec - nextElapsed)
  );
  const progress = clamp(
    Math.round((nextElapsed / state.targetDurationSec) * 10_000) / 10_000,
    0,
    1
  );
  const completed = nextElapsed >= state.targetDurationSec;

  return {
    ...state,
    status: completed ? 'completed' : 'holding',
    elapsedSec: nextElapsed,
    remainingSec,
    progress,
    breath: calculateBreathPhase(nextElapsed),
    currentBpm: calculateHeartbeatBpm(nextElapsed, state.targetDurationSec),
    hapticIntervalMs: calculateHapticIntervalMs(
      nextElapsed,
      state.targetDurationSec
    ),
    updatedAt: now,
    companionMood: completed ? 'cheering' : 'shielding',
  };
}

function buildUrgeSession(
  state: SosSessionState,
  outcome: UrgeOutcome,
  toolUsed: UrgeToolUsed,
  now: number
): UrgeSession {
  return {
    id: state.sessionId,
    habitId: state.habitId,
    toolUsed,
    durationSec: Math.max(0, Math.round(state.elapsedSec)),
    outcome,
    createdAt: state.startedAt,
    revision: 1,
    updatedAt: now,
  };
}

export function completeSosSurfed(
  state: SosSessionState,
  options: {
    toolUsed?: UrgeToolUsed;
    triggerTag?: TriggerTag | null;
    now?: number;
  } = {}
): SosCompletionResult {
  const now = options.now ?? Date.now();
  const nextTriggerTag =
    options.triggerTag !== undefined ? options.triggerTag : state.triggerTag;
  const toolUsed = options.toolUsed ?? 'sos_affirmation';

  const completedState: SosSessionState = {
    ...state,
    status: 'completed',
    triggerTag: nextTriggerTag,
    updatedAt: now,
    companionMood: 'cheering',
  };
  const urgeSession = buildUrgeSession(completedState, 'surfed', toolUsed, now);
  const pigmentDropsAwarded = calculatePigmentDropsForSession(urgeSession);

  return {
    state: completedState,
    urgeSession,
    pigmentDropsAwarded,
    companionMood: 'cheering',
    shouldPromptTriggerReflection: false,
  };
}

export function exitSosEarly(
  state: SosSessionState,
  options: {
    outcome?: 'paused' | 'relapsed';
    triggerTag?: TriggerTag | null;
    toolUsed?: UrgeToolUsed;
    forceLog?: boolean;
    now?: number;
  } = {}
): SosCompletionResult | null {
  const now = options.now ?? Date.now();
  const outcome = options.outcome ?? 'paused';
  const nextTriggerTag =
    options.triggerTag !== undefined ? options.triggerTag : state.triggerTag;
  const toolUsed = options.toolUsed ?? 'sos_affirmation';

  if (
    outcome === 'paused' &&
    !options.forceLog &&
    state.elapsedSec < PAUSE_MIN_ELAPSED_SEC
  ) {
    return null;
  }

  const companionMood: CompanionMood =
    outcome === 'relapsed' ? 'comforting' : 'calm';
  const nextState: SosSessionState = {
    ...state,
    status: outcome,
    triggerTag: nextTriggerTag,
    updatedAt: now,
    companionMood,
  };
  const urgeSession = buildUrgeSession(nextState, outcome, toolUsed, now);
  const pigmentDropsAwarded = calculatePigmentDropsForSession(urgeSession);

  return {
    state: nextState,
    urgeSession,
    pigmentDropsAwarded,
    companionMood,
    shouldPromptTriggerReflection:
      outcome === 'relapsed' || nextTriggerTag === null,
  };
}

export function redirectFromSos(
  state: SosSessionState,
  destination: 'micro_game' | 'soundscape',
  now = Date.now()
): { state: SosSessionState; urgeSession: UrgeSession } {
  const toolUsed: UrgeToolUsed =
    destination === 'micro_game' ? 'bubble_pop' : 'breath_canvas';
  const nextState: SosSessionState = {
    ...state,
    status: 'redirected',
    updatedAt: now,
    companionMood: destination === 'soundscape' ? 'sleeping' : 'shielding',
  };
  const urgeSession = buildUrgeSession(nextState, 'paused', toolUsed, now);
  return { state: nextState, urgeSession };
}
