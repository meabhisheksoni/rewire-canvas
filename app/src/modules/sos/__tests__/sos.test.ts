import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BREATHING_CADENCE_SEC,
  PLASTICITY_WINDOW_DURATION_SEC,
  SOS_SURFED_REWARD_DROPS,
  buildHeartbeatHapticSchedule,
  calculateBreathPhase,
  calculateHapticIntervalMs,
  calculateHeartbeatBpm,
  completeSosSurfed,
  createSosSessionState,
  exitSosEarly,
  pauseHoldToSurf,
  redirectFromSos,
  startHoldToSurf,
  tickSosWindow,
} from '../sosEngine.ts';

test('4-4-6 breathing cadence transitions accurately across inhale, hold, exhale, and cycle wrap', () => {
  const start = calculateBreathPhase(0);
  assert.equal(start.phase, 'inhale');
  assert.equal(start.phaseDurationSec, 4);
  assert.equal(start.haloScale, 0.55);

  const midInhale = calculateBreathPhase(2);
  assert.equal(midInhale.phase, 'inhale');
  assert.equal(midInhale.phaseProgress, 0.5);
  assert.ok(midInhale.haloScale > 0.75 && midInhale.haloScale < 0.8);

  const hold = calculateBreathPhase(5);
  assert.equal(hold.phase, 'hold');
  assert.equal(hold.phaseElapsedSec, 1);
  assert.equal(hold.phaseRemainingSec, 3);
  assert.equal(hold.haloScale, 1.0);

  const exhale = calculateBreathPhase(11);
  assert.equal(exhale.phase, 'exhale');
  assert.equal(exhale.phaseElapsedSec, 3);
  assert.equal(exhale.phaseRemainingSec, 3);
  assert.equal(exhale.phaseDurationSec, 6);
  assert.equal(exhale.phaseProgress, 0.5);

  const cycleTwo = calculateBreathPhase(BREATHING_CADENCE_SEC.cycleTotal + 1);
  assert.equal(cycleTwo.cycleIndex, 1);
  assert.equal(cycleTwo.phase, 'inhale');
  assert.equal(cycleTwo.phaseElapsedSec, 1);
});

test('heartbeat haptic schedule slows from 60 BPM (1000ms) down to 48 BPM (1250ms)', () => {
  assert.equal(calculateHeartbeatBpm(0), 60);
  assert.equal(calculateHapticIntervalMs(0), 1000);

  assert.equal(calculateHeartbeatBpm(30), 54);
  assert.equal(calculateHapticIntervalMs(30), 1111);

  assert.equal(calculateHeartbeatBpm(60), 48);
  assert.equal(calculateHapticIntervalMs(60), 1250);

  const schedule = buildHeartbeatHapticSchedule(PLASTICITY_WINDOW_DURATION_SEC);
  assert.ok(schedule.length > 45);
  assert.equal(schedule[0].timeSec, 0);
  assert.equal(schedule[0].bpm, 60);
  assert.equal(schedule[0].intervalMs, 1000);

  const last = schedule[schedule.length - 1];
  assert.ok(last.timeSec <= 60);
  assert.ok(last.bpm <= 48.5 && last.bpm >= 48);
  assert.ok(last.intervalMs > schedule[0].intervalMs);
});

test('60-second Plasticity Window completion transitions to completed and awards +15 Pigment Drops', () => {
  let state = createSosSessionState({
    sessionId: 'sos_test_1',
    habitId: 'preset_no_porn',
    startedAt: 1_000,
  });
  assert.equal(state.status, 'idle');
  assert.equal(state.companionMood, 'shielding');

  // Ticks while idle do not advance timer
  state = tickSosWindow(state, 5, 6_000);
  assert.equal(state.elapsedSec, 0);

  state = startHoldToSurf(state, 2_000);
  assert.equal(state.status, 'holding');

  state = tickSosWindow(state, 25, 27_000);
  assert.equal(state.elapsedSec, 25);
  assert.equal(state.remainingSec, 35);
  assert.equal(state.breath.phase, 'exhale'); // 25 % 14 = 11 -> exhale

  state = pauseHoldToSurf(state, 28_000);
  assert.equal(state.status, 'paused');

  state = startHoldToSurf(state, 29_000);
  state = tickSosWindow(state, 40, 69_000);

  assert.equal(state.status, 'completed');
  assert.equal(state.elapsedSec, 60);
  assert.equal(state.remainingSec, 0);
  assert.equal(state.progress, 1);
  assert.equal(state.companionMood, 'cheering');

  const resolved = completeSosSurfed(state, {
    triggerTag: 'late_night',
    now: 70_000,
  });

  assert.equal(resolved.urgeSession.id, 'sos_test_1');
  assert.equal(resolved.urgeSession.outcome, 'surfed');
  assert.equal(resolved.urgeSession.durationSec, 60);
  assert.equal(resolved.urgeSession.habitId, 'preset_no_porn');
  assert.equal(resolved.pigmentDropsAwarded, SOS_SURFED_REWARD_DROPS);
  assert.equal(resolved.pigmentDropsAwarded, 15);
  assert.equal(resolved.companionMood, 'cheering');
  assert.equal(resolved.shouldPromptTriggerReflection, false);
});

test('early exit handles accidental <10s dismiss silently, >=10s paused, and relapsed trigger reflection', () => {
  const fresh = createSosSessionState({
    sessionId: 'sos_early',
    habitId: 'preset_smoke_free',
    startedAt: 10_000,
  });

  const held4s = tickSosWindow(startHoldToSurf(fresh, 10_000), 4, 14_000);
  const accidentalDismiss = exitSosEarly(held4s, {
    outcome: 'paused',
    now: 15_000,
  });
  assert.equal(accidentalDismiss, null);

  const held18s = tickSosWindow(held4s, 14, 28_000);
  const pausedResult = exitSosEarly(held18s, {
    outcome: 'paused',
    now: 29_000,
  });
  assert.ok(pausedResult !== null);
  assert.equal(pausedResult.urgeSession.outcome, 'paused');
  assert.equal(pausedResult.urgeSession.durationSec, 18);
  assert.equal(pausedResult.pigmentDropsAwarded, 0);
  assert.equal(pausedResult.companionMood, 'calm');
  assert.equal(pausedResult.shouldPromptTriggerReflection, true);

  const relapsedResult = exitSosEarly(held18s, {
    outcome: 'relapsed',
    triggerTag: 'stress',
    now: 30_000,
  });
  assert.ok(relapsedResult !== null);
  assert.equal(relapsedResult.urgeSession.outcome, 'relapsed');
  assert.equal(relapsedResult.pigmentDropsAwarded, 0);
  assert.equal(relapsedResult.companionMood, 'comforting');
  assert.equal(relapsedResult.shouldPromptTriggerReflection, true);
  assert.equal(relapsedResult.state.triggerTag, 'stress');
});

test('redirectFromSos records pause session toward micro-game or soundscape without penalty', () => {
  const holding = tickSosWindow(
    startHoldToSurf(createSosSessionState({ sessionId: 'sos_redir', startedAt: 1_000 })),
    12,
    13_000
  );

  const toGame = redirectFromSos(holding, 'micro_game', 14_000);
  assert.equal(toGame.state.status, 'redirected');
  assert.equal(toGame.urgeSession.toolUsed, 'bubble_pop');
  assert.equal(toGame.urgeSession.outcome, 'paused');
  assert.equal(toGame.urgeSession.durationSec, 12);

  const toSound = redirectFromSos(holding, 'soundscape', 15_000);
  assert.equal(toSound.state.status, 'redirected');
  assert.equal(toSound.state.companionMood, 'sleeping');
  assert.equal(toSound.urgeSession.toolUsed, 'breath_canvas');
});
