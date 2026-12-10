import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ABSENCE_WELCOME_THRESHOLD_MS,
  STUDIO_COSMETIC_CATALOG,
  applyCompanionEvent,
  buildPipDialogue,
  createInitialCompanionState,
  evaluateAbsenceWelcome,
  getAvailableStudioCatalog,
  resolveStudioLoadout,
  unlockStudioItem,
} from '../companionEngine.ts';
import { PIGMENT_REWARDS } from '../../core/resilience.ts';
import type { Affirmation } from '../../core/types.ts';

const DAY_MS = 86_400_000;

test('Pip 5-state machine transitions deterministically across domain events', () => {
  const t0 = 1_700_000_000_000;
  let state = createInitialCompanionState(t0);
  assert.equal(state.moodState, 'calm');
  assert.equal(state.xp, 0);

  // 1. Tick -> cheering +10 Drops
  const tickRes = applyCompanionEvent(state, {
    type: 'DAY_TICK_STAMPED',
    now: t0 + 1000,
  });
  state = tickRes.state;
  assert.equal(state.moodState, 'cheering');
  assert.equal(tickRes.xpAwarded, PIGMENT_REWARDS.TICK);
  assert.equal(state.xp, 10);

  // 2. Cross with reflection -> comforting +5 Drops (never subtracts)
  const crossRes = applyCompanionEvent(state, {
    type: 'DAY_CROSS_STAMPED',
    hasReflection: true,
    now: t0 + 2000,
  });
  state = crossRes.state;
  assert.equal(state.moodState, 'comforting');
  assert.equal(crossRes.xpAwarded, PIGMENT_REWARDS.CROSS_TRIGGER_REFLECTION);
  assert.equal(state.xp, 15);

  // Cross without reflection -> comforting +0 Drops
  const bareCrossRes = applyCompanionEvent(state, {
    type: 'DAY_CROSS_STAMPED',
    hasReflection: false,
    now: t0 + 3000,
  });
  state = bareCrossRes.state;
  assert.equal(state.moodState, 'comforting');
  assert.equal(state.xp, 15);

  // 3. SOS opened -> shielding
  const sosRes = applyCompanionEvent(state, {
    type: 'SOS_OPENED',
    now: t0 + 4000,
  });
  state = sosRes.state;
  assert.equal(state.moodState, 'shielding');
  assert.equal(state.xp, 15);

  // 4. SOS surfed win -> cheering +15 Drops
  const winRes = applyCompanionEvent(state, {
    type: 'SOS_SURFED_WIN',
    now: t0 + 5000,
  });
  state = winRes.state;
  assert.equal(state.moodState, 'cheering');
  assert.equal(state.xp, 15 + PIGMENT_REWARDS.URGE_SESSION_SURFED);

  // 5. Sleep timer active -> sleeping, stop -> calm
  state = applyCompanionEvent(state, {
    type: 'SLEEP_TIMER_ACTIVE',
    now: t0 + 6000,
  }).state;
  assert.equal(state.moodState, 'sleeping');

  // Tapping Pip while sleeping preserves calm sleep state
  state = applyCompanionEvent(state, {
    type: 'USER_TAPPED_PIP',
    now: t0 + 7000,
  }).state;
  assert.equal(state.moodState, 'sleeping');

  state = applyCompanionEvent(state, {
    type: 'SLEEP_TIMER_STOPPED',
    now: t0 + 8000,
  }).state;
  assert.equal(state.moodState, 'calm');
});

test('Absence recovery after 14+ days welcomes warmly with zero decay or punishment', () => {
  const t0 = 1_700_000_000_000;
  let state = createInitialCompanionState(t0);
  state = applyCompanionEvent(state, {
    type: 'DAY_TICK_STAMPED',
    now: t0 + 1000,
  }).state;
  state = applyCompanionEvent(state, {
    type: 'AFFIRMATION_CREATED',
    now: t0 + 2000,
  }).state;
  const xpBeforeAbsence = state.xp;
  assert.equal(xpBeforeAbsence, 18);

  // Short absence (<72h) does not trigger welcome-back banner
  const shortReturn = evaluateAbsenceWelcome(
    state.updatedAt,
    state.updatedAt + ABSENCE_WELCOME_THRESHOLD_MS - 1000
  );
  assert.equal(shortReturn.isReturningAfterAbsence, false);
  assert.equal(shortReturn.xpDelta, 0);
  assert.equal(shortReturn.penaltyApplied, false);

  // 14-day absence returns warmly with 0 XP loss
  const returned = applyCompanionEvent(state, {
    type: 'RETURNED_TO_CANVAS',
    now: state.updatedAt + 14 * DAY_MS,
  });
  assert.equal(returned.state.xp, xpBeforeAbsence);
  assert.equal(returned.state.moodState, 'calm');
  assert.equal(returned.welcome.isReturningAfterAbsence, true);
  assert.equal(returned.welcome.daysAway, 14);
  assert.equal(returned.welcome.xpDelta, 0);
  assert.equal(returned.welcome.penaltyApplied, false);
  assert.ok(
    returned.welcome.greeting?.includes('I kept your paints fresh while you were away')
  );

  const dialogue = buildPipDialogue({
    moodState: returned.state.moodState,
    welcome: returned.welcome,
  });
  assert.equal(dialogue.source, 'welcome_back');
  assert.ok(dialogue.text.includes('kept your paints fresh'));
});

test('Pigment Drops studio catalog unlocks and equips items safely', () => {
  const t0 = 1_700_000_000_000;
  let state = createInitialCompanionState(t0);

  // Earn 40 Pigment Drops (4 ticks)
  for (let i = 1; i <= 4; i++) {
    state = applyCompanionEvent(state, {
      type: 'DAY_TICK_STAMPED',
      now: t0 + i * 1000,
    }).state;
  }
  assert.equal(state.xp, 40);
  assert.ok(STUDIO_COSMETIC_CATALOG.length >= 9);

  // Cannot unlock 60-drop brush_starlight yet
  const tooExpensive = unlockStudioItem(state, 'brush_starlight', t0 + 5000);
  assert.equal(tooExpensive.unlocked, false);
  assert.equal(tooExpensive.reason, 'insufficient_drops');
  assert.equal(tooExpensive.needed, 20);
  assert.equal(tooExpensive.state.xp, 40);

  // Can unlock 20-drop acc_beret
  const unlockedBeret = unlockStudioItem(state, 'acc_beret', t0 + 6000);
  assert.equal(unlockedBeret.unlocked, true);
  assert.equal(unlockedBeret.state.xp, 20);
  assert.ok(unlockedBeret.state.unlockedBrushes.includes('acc_beret'));

  // Re-unlocking already owned item is a safe no-op
  const duplicate = unlockStudioItem(unlockedBeret.state, 'acc_beret', t0 + 7000);
  assert.equal(duplicate.unlocked, false);
  assert.equal(duplicate.alreadyOwned, true);
  assert.equal(duplicate.state.xp, 20);

  // Equipping owned vs unowned items falls back safely
  const loadout = resolveStudioLoadout(unlockedBeret.state, {
    brushId: 'brush_starlight',
    accessoryId: 'acc_beret',
  });
  assert.equal(loadout.brushId, 'brush_sage');
  assert.equal(loadout.accessoryId, 'acc_beret');
  assert.equal(loadout.paperId, 'paper_cotton');

  const catalogView = getAvailableStudioCatalog(unlockedBeret.state);
  const beretEntry = catalogView.find((c) => c.id === 'acc_beret');
  assert.equal(beretEntry?.isUnlocked, true);
  assert.equal(beretEntry?.dropsNeeded, 0);
});

test('Pip shielding dialogue quotes pinned personal affirmations', () => {
  const affirmations: Affirmation[] = [
    {
      id: 'aff_1',
      habitId: 'preset_no_porn',
      textContent: 'I protect my morning clarity and real energy.',
      audioFileName: null,
      audioDurationMs: 0,
      isPinnedForSos: true,
      playCount: 0,
      revision: 1,
      updatedAt: 1_700_000_000_000,
      deletedAt: null,
    },
    {
      id: 'aff_deleted',
      habitId: null,
      textContent: 'Should never appear',
      audioFileName: null,
      audioDurationMs: 0,
      isPinnedForSos: true,
      playCount: 0,
      revision: 2,
      updatedAt: 1_700_000_000_000,
      deletedAt: 1_700_000_001_000,
    },
  ];

  const shieldDialogue = buildPipDialogue({
    moodState: 'shielding',
    petName: 'Pip',
    affirmations,
  });
  assert.equal(shieldDialogue.source, 'user_affirmation');
  assert.equal(shieldDialogue.affirmationId, 'aff_1');
  assert.ok(shieldDialogue.text.includes('I protect my morning clarity'));

  const comfortDialogue = buildPipDialogue({
    moodState: 'comforting',
    triggerTag: 'late_night',
  });
  assert.equal(comfortDialogue.source, 'companion');
  assert.ok(comfortDialogue.text.includes('late night'));
});
