import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BREATH_478_SEC,
  BreathCanvasEngine,
  BubblePopEngine,
  DEFAULT_GAME_DURATION_SEC,
  DotDashEngine,
  FULL_ROUND_PIGMENT_DROPS,
  INK_DOODLE_PALETTE,
  InkDoodleEngine,
  MICRO_GAMES_CATALOG,
  PARTIAL_SURFED_PIGMENT_DROPS,
  buildSmoothedSvgPath,
  completeGameSession,
} from '../gamesEngine.ts';

test('Micro-games catalog lists all 4 offline urge-surfing tools', () => {
  assert.deepEqual(
    MICRO_GAMES_CATALOG.map((g) => g.id),
    ['breath_canvas', 'bubble_pop', 'ink_doodle', 'dot_dash']
  );
  for (const game of MICRO_GAMES_CATALOG) {
    assert.equal(game.durationSec, DEFAULT_GAME_DURATION_SEC);
  }
});

test('BreathCanvasEngine drives 4-7-8 breathing phases, mandala scaling, and 60s completion', () => {
  const engine = new BreathCanvasEngine(60);
  const start = engine.getSnapshot();
  assert.equal(start.phase, 'inhale');
  assert.equal(start.petalCount, 6);
  assert.equal(start.isCompleted, false);

  // Step 2s into 4s inhale -> halfway bloom
  const stepInhale = engine.step(2);
  assert.equal(stepInhale.snapshot.phase, 'inhale');
  assert.equal(stepInhale.snapshot.phaseProgress, 0.5);
  assert.ok(stepInhale.snapshot.mandalaScale > 0.6);

  // Step 2s -> enters 7s hold phase
  const enterHold = engine.step(BREATH_478_SEC.inhale - 2);
  assert.equal(enterHold.phaseChanged, true);
  assert.equal(enterHold.snapshot.phase, 'hold');
  assert.equal(enterHold.snapshot.mandalaScale, 1.0);

  // Step 7s -> enters 8s exhale phase
  const enterExhale = engine.step(BREATH_478_SEC.hold);
  assert.equal(enterExhale.phaseChanged, true);
  assert.equal(enterExhale.snapshot.phase, 'exhale');

  // Complete full 19s cycle -> 1 cycle completed, petal count expands
  const cycleDone = engine.step(BREATH_478_SEC.exhale);
  assert.equal(cycleDone.snapshot.cyclesCompleted, 1);
  assert.equal(cycleDone.snapshot.petalCount, 8);
  assert.equal(cycleDone.snapshot.paintedRings, 1);

  // Step remaining 41s -> 60s full completion
  const finished = engine.step(41);
  assert.equal(finished.snapshot.elapsedSec, 60);
  assert.equal(finished.snapshot.remainingSec, 0);
  assert.equal(finished.snapshot.isCompleted, true);
  assert.equal(finished.snapshot.cyclesCompleted, 3);
});

test('BubblePopEngine spawns buoyant bubbles, tracks combos/splatter particles, and completes at 60s', () => {
  const engine = new BubblePopEngine({
    width: 360,
    height: 480,
    targetBubbleCount: 16,
    seed: 123,
  });

  const initial = engine.getSnapshot();
  assert.equal(initial.bubbles.length, 16);
  assert.equal(initial.score, 0);

  const firstBubble = initial.bubbles[0]!;
  const initialY = firstBubble.y;

  // Physics step moves bubbles upward
  const afterStep = engine.step(0.5);
  const movedBubble = afterStep.bubbles.find((b) => b.id === firstBubble.id)!;
  assert.ok(movedBubble.y < initialY, 'Bubble should drift upward');

  // Pop two bubbles within combo window -> combo increases & score scales
  const target1 = afterStep.bubbles[0]!;
  const popped1 = engine.popAt(target1.x, target1.y);
  assert.ok(popped1);
  assert.equal(engine.getSnapshot().poppedCount, 1);
  assert.equal(engine.getSnapshot().combo, 1);
  assert.equal(engine.getSnapshot().score, 10);
  assert.equal(engine.getSnapshot().particles.length, 6);

  const target2 = engine.getSnapshot().bubbles[1]!;
  const popped2 = engine.popAt(target2.x, target2.y);
  assert.ok(popped2);
  assert.equal(engine.getSnapshot().poppedCount, 2);
  assert.equal(engine.getSnapshot().combo, 2);
  assert.equal(engine.getSnapshot().score, 30); // 10 + 20

  // Missing a pop (tapping empty corner) returns null
  assert.equal(engine.popAt(-999, -999), null);

  // Waiting > 2.5s resets active combo while preserving bestCombo & score
  engine.step(3.0);
  const afterComboDecay = engine.getSnapshot();
  assert.equal(afterComboDecay.combo, 0);
  assert.equal(afterComboDecay.bestCombo, 2);
  assert.equal(afterComboDecay.particles.length, 0); // particles faded out

  // Advance to 60s completion
  engine.step(60);
  assert.equal(engine.getSnapshot().isCompleted, true);
  assert.equal(engine.popAt(100, 100), null);
});

test('InkDoodleEngine smooths paths, cycles pigment colors, prunes vertices, and fades strokes', () => {
  const path = buildSmoothedSvgPath([
    { x: 10, y: 10 },
    { x: 30, y: 20 },
    { x: 50, y: 10 },
  ]);
  assert.ok(path.startsWith('M 10.0 10.0'));
  assert.ok(path.includes('Q 30.0 20.0'));

  const engine = new InkDoodleEngine({
    durationSec: 60,
    maxVertices: 12,
    autoFadeStrokes: true,
  });

  assert.equal(engine.getActiveColor(), INK_DOODLE_PALETTE[0]);

  engine.beginStroke(10, 10);
  // Micro-jitter (<2.5px) is filtered out
  assert.equal(engine.addPoint(10.5, 10.5), false);
  assert.equal(engine.addPoint(25, 25), true);
  assert.equal(engine.addPoint(45, 30), true);
  engine.endStroke();

  // Auto-cycle advances to next pigment color
  assert.equal(engine.getActiveColor(), INK_DOODLE_PALETTE[1]);
  assert.equal(engine.getSnapshot().strokesDrawn, 1);

  // Exceeding maxVertices prunes oldest strokes cleanly
  for (let s = 0; s < 5; s++) {
    engine.beginStroke(s * 10, s * 10);
    for (let p = 1; p <= 4; p++) {
      engine.addPoint(s * 10 + p * 10, s * 10 + p * 10);
    }
    engine.endStroke();
  }
  assert.ok(engine.getTotalVertices() <= 12);

  // Aging strokes by 15s fades and prunes them cleanly
  engine.step(15);
  assert.equal(engine.getSnapshot().strokes.length, 0);

  engine.step(45);
  assert.equal(engine.getSnapshot().isCompleted, true);
});

test('DotDashEngine shrinks target windows, scores hits/misses, builds constellation, and finishes at 60s', () => {
  const engine = new DotDashEngine({
    width: 360,
    height: 480,
    durationSec: 60,
    seed: 99,
  });

  const start = engine.getSnapshot();
  assert.ok(start.activeTarget);
  assert.ok(Math.abs(start.currentWindowSec - 1.8) < 1e-6);

  // Tap current target -> hit, combo +1, constellation grows
  const t1 = start.activeTarget!;
  const hitResult = engine.tapAt(t1.x, t1.y);
  assert.equal(hitResult.hit, true);
  const afterHit = engine.getSnapshot();
  assert.equal(afterHit.hits, 1);
  assert.equal(afterHit.combo, 1);
  assert.equal(afterHit.constellation.length, 1);
  assert.equal(afterHit.score, 20);

  // Tap far away -> miss, combo resets to 0
  const missResult = engine.tapAt(-500, -500);
  assert.equal(missResult.hit, false);
  const afterMiss = engine.getSnapshot();
  assert.equal(afterMiss.misses, 1);
  assert.equal(afterMiss.combo, 0);
  assert.equal(afterMiss.accuracyPct, 50);

  // Letting target expire counts as timed-out miss and spawns fresh target
  const currentTarget = afterMiss.activeTarget!;
  const beforeId = currentTarget.id;
  engine.step(currentTarget.ttlSec + 0.05);
  const afterTimeout = engine.getSnapshot();
  assert.equal(afterTimeout.misses, 2);
  assert.ok(afterTimeout.activeTarget);
  assert.notEqual(afterTimeout.activeTarget!.id, beforeId);

  // Advancing toward 60s tightens the reaction window toward 0.7s
  engine.step(45);
  const late = engine.getSnapshot();
  assert.ok(late.currentWindowSec < 1.2);

  // Completing 60s clears active target and sets isCompleted
  engine.step(20);
  const done = engine.getSnapshot();
  assert.equal(done.isCompleted, true);
  assert.equal(done.activeTarget, null);
});

test('completeGameSession produces canonical UrgeSession and Pigment Drop awards', () => {
  const fullWin = completeGameSession({
    gameId: 'breath_canvas',
    habitId: 'preset_no_porn',
    elapsedSec: 60,
    completedFullRound: true,
    now: 1_700_000_000_000,
    sessionId: 'sess_full',
  });
  assert.equal(fullWin.pigmentDropsAwarded, FULL_ROUND_PIGMENT_DROPS);
  assert.equal(fullWin.completedFullRound, true);
  assert.deepEqual(fullWin.session, {
    id: 'sess_full',
    habitId: 'preset_no_porn',
    toolUsed: 'breath_canvas',
    durationSec: 60,
    outcome: 'surfed',
    createdAt: 1_700_000_000_000,
    revision: 1,
    updatedAt: 1_700_000_000_000,
  });

  const partialWin = completeGameSession({
    gameId: 'bubble_pop',
    habitId: null,
    elapsedSec: 25,
    completedFullRound: false,
    score: 140,
    now: 1_700_000_010_000,
    sessionId: 'sess_partial',
  });
  assert.equal(partialWin.pigmentDropsAwarded, PARTIAL_SURFED_PIGMENT_DROPS);
  assert.equal(partialWin.session.outcome, 'paused');
  assert.equal(partialWin.score, 140);

  const briefExit = completeGameSession({
    gameId: 'dot_dash',
    elapsedSec: 9,
    completedFullRound: false,
    now: 1_700_000_020_000,
    sessionId: 'sess_brief',
  });
  assert.equal(briefExit.pigmentDropsAwarded, 0);
  assert.equal(briefExit.session.outcome, 'paused');
});
