import assert from 'node:assert/strict';
import test from 'node:test';

import {
  InMemoryKeyValueBackend,
  InMemorySqlExecutor,
  SqliteHabitRepository,
  createFastStore,
  runMigrations,
} from '../../../db/index.ts';
import {
  commitOnboardingToRepository,
  configureCustomTrack,
  createInitialOnboardingState,
  finalizeOnboarding,
  getSuggestedAffirmations,
  goToNextOnboardingStep,
  goToPreviousOnboardingStep,
  setCompanionName,
  setFirstAffirmationText,
  setPrivacyAccepted,
  togglePresetTrack,
  validateOnboardingStep,
} from '../onboardingFlow.ts';

test('Onboarding 4-step state machine enforces step validation cleanly', () => {
  let state = createInitialOnboardingState();
  assert.equal(state.currentStep, 1);

  // Step 1: Cannot proceed if privacy promise is unaccepted
  state = setPrivacyAccepted(state, false);
  const blockedStep1 = goToNextOnboardingStep(state);
  assert.equal(blockedStep1.state.currentStep, 1);
  assert.ok(blockedStep1.error);

  state = setPrivacyAccepted(state, true);
  state = goToNextOnboardingStep(state).state;
  assert.equal(state.currentStep, 2);

  // Step 2: Cannot proceed with zero selected tracks
  state = togglePresetTrack(state, 'porn'); // unselect default
  const blockedStep2Empty = goToNextOnboardingStep(state);
  assert.equal(blockedStep2Empty.state.currentStep, 2);
  assert.ok(blockedStep2Empty.error);

  // Custom track enabled without valid title -> invalid
  state = configureCustomTrack(state, { enabled: true, title: 'A' });
  assert.equal(validateOnboardingStep(state, 2).valid, false);

  state = configureCustomTrack(state, {
    enabled: true,
    title: 'Mindful Mornings',
  });
  state = togglePresetTrack(state, 'procrastination');
  state = goToNextOnboardingStep(state).state;
  assert.equal(state.currentStep, 3);

  // Step 3: Companion name validation (cannot be blank or > 24 chars)
  state = setCompanionName(state, '   ');
  assert.equal(goToNextOnboardingStep(state).state.currentStep, 3);
  state = setCompanionName(state, 'A'.repeat(25));
  assert.equal(validateOnboardingStep(state, 3).valid, false);

  state = setCompanionName(state, 'Brushy');
  state = goToNextOnboardingStep(state).state;
  assert.equal(state.currentStep, 4);

  // Step 4: Affirmation validation
  state = setFirstAffirmationText(state, 'hi');
  assert.equal(validateOnboardingStep(state, 4).valid, false);

  state = setFirstAffirmationText(state, 'Start messy for 5 calm minutes.');
  const doneStep = goToNextOnboardingStep(state);
  assert.equal(doneStep.error, null);
  assert.equal(doneStep.state.completed, true);

  // Back navigation resets completed flag and returns to Step 3
  const back = goToPreviousOnboardingStep(doneStep.state);
  assert.equal(back.currentStep, 3);
  assert.equal(back.completed, false);
});

test('finalizeOnboarding seeds preset + custom habits, companion state, and SOS-pinned affirmation', () => {
  let state = createInitialOnboardingState();
  state = togglePresetTrack(state, 'procrastination');
  state = togglePresetTrack(state, 'smoking');
  state = configureCustomTrack(state, {
    enabled: true,
    title: 'Zero Doomscroll',
    colorHex: '#9B8EC4',
  });
  state = setCompanionName(state, 'Mochi');

  const suggestions = getSuggestedAffirmations(state);
  assert.ok(suggestions.length >= 3);
  state = setFirstAffirmationText(state, suggestions[0]);

  const payload = finalizeOnboarding(state, 1_700_000_000_000);
  assert.equal(payload.onboardingCompleted, true);
  assert.equal(payload.habits.length, 4);
  assert.deepEqual(
    payload.habits.map((h) => h.category),
    ['porn', 'procrastination', 'smoking', 'custom']
  );
  assert.equal(payload.habits[3].id, 'custom_zero_doomscroll');
  assert.equal(payload.habits[3].colorHex, '#9B8EC4');

  assert.equal(payload.companionState.petName, 'Mochi');
  assert.equal(payload.companionState.xp, 0);
  assert.equal(payload.companionState.moodState, 'calm');

  assert.equal(payload.initialAffirmation.isPinnedForSos, true);
  assert.equal(payload.initialAffirmation.habitId, 'preset_no_porn');
  assert.equal(payload.initialAffirmation.textContent, suggestions[0]);
});

test('commitOnboardingToRepository persists tracks, companion, initial affirmation, and FastStore flag', async () => {
  const executor = new InMemorySqlExecutor();
  await runMigrations(executor);
  const repo = new SqliteHabitRepository(executor);
  const fastStore = createFastStore(new InMemoryKeyValueBackend());

  assert.equal(fastStore.isOnboardingComplete(), false);

  let state = createInitialOnboardingState();
  state = togglePresetTrack(state, 'smoking');
  state = setCompanionName(state, 'Pip');
  state = setFirstAffirmationText(
    state,
    'Clear air and calm focus beat five minutes of fog.'
  );

  const payload = await commitOnboardingToRepository(
    state,
    repo,
    fastStore,
    1_700_000_123_000
  );

  const savedHabits = await repo.listHabits();
  assert.equal(savedHabits.length, 2);
  assert.equal(savedHabits[0].id, payload.habits[0].id);

  const savedCompanion = await repo.getCompanionState();
  assert.equal(savedCompanion.petName, 'Pip');

  const pinnedAffirmations = await repo.listAffirmations({ pinnedOnly: true });
  assert.equal(pinnedAffirmations.length, 1);
  assert.equal(
    pinnedAffirmations[0].textContent,
    'Clear air and calm focus beat five minutes of fog.'
  );
  assert.equal(fastStore.isOnboardingComplete(), true);
});
