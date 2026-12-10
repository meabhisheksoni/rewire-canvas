import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DOODLE_CANVAS_HEIGHT,
  DOODLE_CANVAS_WIDTH,
  DOODLE_MAX_STROKE_WIDTH,
  DOODLE_MIN_STROKE_WIDTH,
  MAX_SOS_PINNED_AFFIRMATIONS,
  MAX_VOICE_MEMO_DURATION_MS,
  MIN_VOICE_MEMO_DURATION_MS,
  buildDoodleSvgPath,
  buildOfflineVoiceFileName,
  createAffirmationRecord,
  filterAffirmations,
  formatAudioDuration,
  getSosCarouselDeck,
  getStarterPromptsForCategory,
  incrementAffirmationPlayCount,
  matchAffirmationsByTrigger,
  parseDoodleStrokesJson,
  sanitizeDoodleStrokes,
  softDeleteAffirmationRecord,
  sortAffirmationsForSos,
  toggleAffirmationSosPin,
  validateVoiceMemoDuration,
  type PersonalAffirmation,
} from '../affirmationsLogic.ts';

function makeAffirmation(
  id: string,
  overrides: Partial<PersonalAffirmation> = {}
): PersonalAffirmation {
  return {
    id,
    habitId: null,
    textContent: `Reminder ${id}`,
    audioFileName: null,
    audioDurationMs: 0,
    isPinnedForSos: false,
    playCount: 0,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
    triggerTag: null,
    doodleStrokes: [],
    doodleStrokesJson: null,
    ...overrides,
  };
}

test('SOS pin priority sorting places pinned affirmations first and excludes deleted rows', () => {
  const cards: PersonalAffirmation[] = [
    makeAffirmation('a1', { isPinnedForSos: false, updatedAt: 9_000 }),
    makeAffirmation('a2', { isPinnedForSos: true, updatedAt: 2_000 }),
    makeAffirmation('a3', {
      isPinnedForSos: true,
      updatedAt: 5_000,
      deletedAt: 6_000,
    }),
    makeAffirmation('a4', { isPinnedForSos: true, updatedAt: 4_000 }),
    makeAffirmation('a5', { isPinnedForSos: false, updatedAt: 3_000 }),
  ];

  const sorted = sortAffirmationsForSos(cards);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ['a4', 'a2', 'a1', 'a5']
  );
});

test('getSosCarouselDeck enforces max 5 pinned priority and boosts trigger/habit matches', () => {
  const cards: PersonalAffirmation[] = [
    makeAffirmation('p1', {
      isPinnedForSos: true,
      habitId: 'h_focus',
      triggerTag: 'boredom',
      updatedAt: 100,
    }),
    makeAffirmation('p2', {
      isPinnedForSos: true,
      habitId: 'h_porn',
      triggerTag: 'late_night',
      updatedAt: 200,
    }),
    makeAffirmation('p3', { isPinnedForSos: true, updatedAt: 300 }),
    makeAffirmation('p4', { isPinnedForSos: true, updatedAt: 400 }),
    makeAffirmation('p5', { isPinnedForSos: true, updatedAt: 500 }),
    makeAffirmation('p6', { isPinnedForSos: true, updatedAt: 600 }),
    makeAffirmation('u1', {
      isPinnedForSos: false,
      triggerTag: 'late_night',
      updatedAt: 900,
    }),
  ];

  const deck = getSosCarouselDeck(cards, {
    habitId: 'h_porn',
    triggerTag: 'late_night',
    maxPinned: MAX_SOS_PINNED_AFFIRMATIONS,
  });

  // p2 matches both triggerTag and habitId so it surfaces first among pinned cards
  assert.equal(deck[0].id, 'p2');
  // At most 5 pinned cards sit ahead of unpinned cards
  const firstUnpinnedIndex = deck.findIndex((c) => !c.isPinnedForSos);
  assert.equal(firstUnpinnedIndex, 5);
  assert.equal(deck[5].id, 'u1');
  assert.equal(deck[6].isPinnedForSos, true);
});

test('toggleAffirmationSosPin respects the 5-card SOS pin limit when pinning but allows unpinning', () => {
  const unpinned = makeAffirmation('extra', { isPinnedForSos: false });
  const blocked = toggleAffirmationSosPin(
    unpinned,
    MAX_SOS_PINNED_AFFIRMATIONS,
    12_345
  );
  assert.equal(blocked.changed, false);
  assert.equal(blocked.limitReached, true);
  assert.equal(blocked.affirmation.isPinnedForSos, false);

  const pinned = makeAffirmation('pinned', { isPinnedForSos: true, revision: 2 });
  const unpinnedResult = toggleAffirmationSosPin(pinned, 5, 12_345);
  assert.equal(unpinnedResult.changed, true);
  assert.equal(unpinnedResult.limitReached, false);
  assert.equal(unpinnedResult.affirmation.isPinnedForSos, false);
  assert.equal(unpinnedResult.affirmation.revision, 3);
  assert.equal(unpinnedResult.affirmation.updatedAt, 12_345);
});

test('trigger-tag matching and search filtering match tags, hashtags, voice, and doodles', () => {
  const cards: PersonalAffirmation[] = [
    makeAffirmation('late_pinned', {
      textContent: 'Step away from screens after 10pm',
      triggerTag: 'late_night',
      isPinnedForSos: true,
      habitId: 'h_porn',
      updatedAt: 100,
    }),
    makeAffirmation('late_hashtag', {
      textContent: 'Keep phone outside bedroom #LateNight',
      triggerTag: null,
      isPinnedForSos: false,
      audioFileName: 'affirmations/voice_1.m4a',
      audioDurationMs: 12_000,
      updatedAt: 200,
    }),
    makeAffirmation('doodle_stress', {
      textContent: 'Breathe through stress',
      triggerTag: 'stress',
      doodleStrokes: [
        {
          colorHex: '#2E8B6E',
          strokeWidth: 4,
          pointsSvgPath: 'M 10 10 L 80 80',
        },
      ],
      updatedAt: 300,
    }),
  ];

  const lateMatches = matchAffirmationsByTrigger(
    cards,
    'late_night',
    'h_porn'
  );
  assert.deepEqual(
    lateMatches.map((c) => c.id),
    ['late_pinned', 'late_hashtag']
  );

  const voiceOnly = filterAffirmations(cards, { mode: 'voice' });
  assert.deepEqual(
    voiceOnly.map((c) => c.id),
    ['late_hashtag']
  );

  const doodleOnly = filterAffirmations(cards, { mode: 'doodle' });
  assert.deepEqual(
    doodleOnly.map((c) => c.id),
    ['doodle_stress']
  );

  const searchLate = filterAffirmations(cards, { query: '#Late Night' });
  assert.deepEqual(
    searchLate.map((c) => c.id),
    ['late_pinned']
  );
});

test('starter affirmation prompts exist for porn, procrastination, and smoking', () => {
  const porn = getStarterPromptsForCategory('porn');
  const procrastination = getStarterPromptsForCategory('procrastination');
  const smoking = getStarterPromptsForCategory('smoking');

  assert.ok(porn.length >= 1);
  assert.ok(procrastination.length >= 1);
  assert.ok(smoking.length >= 1);
  assert.ok(porn[0].textContent.length > 20);
  assert.ok(procrastination[0].textContent.length > 20);
  assert.ok(smoking[0].textContent.length > 20);
});

test('doodle SVG path builder and bounding sanitizer clamp out-of-bounds and invalid values', () => {
  const path = buildDoodleSvgPath([
    { x: -25, y: 12.34 },
    { x: 450, y: 260 },
    { x: Number.NaN, y: 50 },
    { x: 150.25, y: 100.75 },
  ]);

  assert.equal(
    path,
    `M 0 12.3 L ${DOODLE_CANVAS_WIDTH} ${DOODLE_CANVAS_HEIGHT} L 150.3 100.8`
  );

  const singleDot = buildDoodleSvgPath([{ x: 300, y: 100 }]);
  assert.equal(singleDot, 'M 300 100 L 299.9 100');

  const sanitized = sanitizeDoodleStrokes([
    {
      colorHex: 'not-a-color',
      strokeWidth: 99,
      pointsSvgPath: 'M -10 -5 L 350 240',
    },
    {
      colorHex: '#2E8B6E',
      strokeWidth: 0,
      pointsSvgPath: 'invalid path data',
    },
    {
      colorHex: '#3D5275',
      strokeWidth: 6,
      pointsSvgPath: 'M 20 30 Q 400 -20 120 180',
    },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].colorHex, '#2B2836');
  assert.equal(sanitized[0].strokeWidth, DOODLE_MAX_STROKE_WIDTH);
  assert.equal(sanitized[0].pointsSvgPath, 'M 0 0 L 300 200');
  assert.equal(sanitized[1].pointsSvgPath, 'M 20 30 Q 300 0 120 180');

  const parsed = parseDoodleStrokesJson(
    JSON.stringify([
      { colorHex: '#E8A838', strokeWidth: -3, pointsSvgPath: 'M 5 5 L 15 15' },
    ])
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].strokeWidth, DOODLE_MIN_STROKE_WIDTH);
});

test('voice memo duration validation enforces 1s minimum and 60s maximum', () => {
  assert.deepEqual(validateVoiceMemoDuration(-500), {
    valid: false,
    clampedMs: 0,
    reason: 'invalid',
  });
  assert.deepEqual(validateVoiceMemoDuration(Number.NaN), {
    valid: false,
    clampedMs: 0,
    reason: 'invalid',
  });
  assert.deepEqual(validateVoiceMemoDuration(750), {
    valid: false,
    clampedMs: 750,
    reason: 'too_short',
  });
  assert.deepEqual(validateVoiceMemoDuration(MIN_VOICE_MEMO_DURATION_MS), {
    valid: true,
    clampedMs: 1_000,
    reason: 'ok',
  });
  assert.deepEqual(validateVoiceMemoDuration(14_200), {
    valid: true,
    clampedMs: 14_200,
    reason: 'ok',
  });
  assert.deepEqual(validateVoiceMemoDuration(75_000), {
    valid: false,
    clampedMs: MAX_VOICE_MEMO_DURATION_MS,
    reason: 'too_long',
  });
  assert.equal(formatAudioDuration(14_200), '0:14');
  assert.equal(buildOfflineVoiceFileName('card-1/a'), 'affirmations/voice_card-1_a.m4a');
});

test('createAffirmationRecord, play-count increment, and soft delete preserve immutability', () => {
  const created = createAffirmationRecord(
    {
      id: 'aff_1',
      textContent: '  Stay steady tonight.  ',
      audioFileName: 'affirmations/voice_aff_1.m4a',
      audioDurationMs: 500, // too short -> stripped safely
      doodleStrokes: [
        {
          colorHex: '#2E8B6E',
          strokeWidth: 4,
          pointsSvgPath: 'M -5 10 L 50 50',
        },
      ],
      triggerTag: 'late_night',
      isPinnedForSos: true,
    },
    10_000
  );

  assert.equal(created.textContent, 'Stay steady tonight.');
  assert.equal(created.audioFileName, null);
  assert.equal(created.audioDurationMs, 0);
  assert.equal(created.doodleStrokes?.[0].pointsSvgPath, 'M 0 10 L 50 50');

  const played = incrementAffirmationPlayCount(created, 20_000);
  assert.equal(created.playCount, 0);
  assert.equal(played.playCount, 1);
  assert.equal(played.revision, 2);
  assert.equal(played.updatedAt, 20_000);

  const deleted = softDeleteAffirmationRecord(played, 30_000);
  assert.equal(deleted.deletedAt, 30_000);
  assert.equal(deleted.isPinnedForSos, false);
  assert.equal(deleted.revision, 3);
});
