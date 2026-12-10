import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import {
  InMemoryKeyValueBackend,
  InMemorySqlExecutor,
  SqliteHabitRepository,
  createFastStore,
  initializeDatabasePragmas,
  runMigrations,
  type HabitRepository,
  type SqlBindValue,
  type SqlExecutor,
} from '../../../db/index.ts';
import {
  DAYLIGHT_PALETTE,
  TWILIGHT_PALETTE,
  getThemePalette,
} from '../../../theme/tokens.ts';
import {
  PIGMENT_REWARDS,
  calculateMonthlyStats,
  calculatePigmentDropsForAffirmation,
  calculatePigmentDropsForLog,
  calculatePigmentDropsForSession,
  calculateTotalPigmentDrops,
  getCanvasStage,
  stampDailyLog,
} from '../resilience.ts';
import type { Affirmation, DailyLog, UrgeSession } from '../types.ts';

function makeLog(
  day: number,
  status: 'tick' | 'cross',
  overrides: Partial<DailyLog> = {}
): DailyLog {
  const padded = String(day).padStart(2, '0');
  const habitId = overrides.habitId ?? 'preset_no_porn';
  const logDate = overrides.logDate ?? `2026-12-${padded}`;
  return {
    id: `${habitId}_${logDate}`,
    habitId,
    logDate,
    status,
    urgeIntensity: 0,
    triggerTag: null,
    note: null,
    revision: 1,
    updatedAt: 1_700_000_000_000 + day,
    deletedAt: null,
    ...overrides,
  };
}

class NodeSqliteExecutor implements SqlExecutor {
  private readonly db: DatabaseSync;

  constructor() {
    this.db = new DatabaseSync(':memory:');
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async run(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...params);
    return { changes: Number(result.changes) };
  }

  async getFirst<T>(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params) as T | undefined;
    return row ?? null;
  }

  async getAll<T>(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }
}

test('Canvas Stage progression maps cumulative ticks cleanly (0..4)', () => {
  assert.equal(getCanvasStage(0), 0);
  assert.equal(getCanvasStage(2), 0);
  assert.equal(getCanvasStage(3), 1);
  assert.equal(getCanvasStage(6), 1);
  assert.equal(getCanvasStage(7), 2);
  assert.equal(getCanvasStage(14), 2);
  assert.equal(getCanvasStage(15), 3);
  assert.equal(getCanvasStage(23), 3);
  assert.equal(getCanvasStage(24), 4);
  assert.equal(getCanvasStage(31), 4);
});

test('Win percentage and clear run math handle empty, mixed, and gapped logs', () => {
  const emptyStats = calculateMonthlyStats([]);
  assert.deepEqual(emptyStats, {
    tickCount: 0,
    crossCount: 0,
    winPercentage: 0,
    currentClearRun: 0,
    bestClearRun: 0,
    canvasStage: 0,
    triggerInsightCount: 0,
  });

  const logs: DailyLog[] = [
    makeLog(1, 'tick'),
    makeLog(2, 'tick'),
    makeLog(3, 'tick'),
    makeLog(4, 'cross', { triggerTag: 'stress', urgeIntensity: 4 }),
    makeLog(5, 'tick'),
    makeLog(6, 'tick'),
    // Day 7 soft-deleted log must be ignored completely
    makeLog(7, 'cross', { deletedAt: 1_700_000_009_999, triggerTag: 'boredom' }),
  ];

  const stats = calculateMonthlyStats(logs, { asOfDate: '2026-12-06' });
  assert.equal(stats.tickCount, 5);
  assert.equal(stats.crossCount, 1);
  assert.equal(stats.winPercentage, 83); // 5 / 6 = 83.33% -> 83
  assert.equal(stats.bestClearRun, 3);
  assert.equal(stats.currentClearRun, 2);
  assert.equal(stats.canvasStage, 1);
  assert.equal(stats.triggerInsightCount, 1);

  // If 2+ days elapse without a check-in, currentClearRun drops to 0 while bestClearRun stays 3
  const staleStats = calculateMonthlyStats(logs, { asOfDate: '2026-12-09' });
  assert.equal(staleStats.currentClearRun, 0);
  assert.equal(staleStats.bestClearRun, 3);
});

test('Non-destructive cross (✗) preserves month ticks and Canvas Stage while advancing trigger insights', () => {
  let logs: DailyLog[] = [];
  for (let day = 1; day <= 15; day++) {
    logs = stampDailyLog(logs, makeLog(day, 'tick'));
  }

  const beforeCross = calculateMonthlyStats(logs);
  assert.equal(beforeCross.tickCount, 15);
  assert.equal(beforeCross.canvasStage, 3);
  assert.equal(beforeCross.triggerInsightCount, 0);

  // Stamp a cross with a trigger tag on day 16
  logs = stampDailyLog(
    logs,
    makeLog(16, 'cross', {
      triggerTag: 'late_night',
      urgeIntensity: 4,
      note: 'Felt tired after midnight',
    })
  );

  const afterCross = calculateMonthlyStats(logs);
  assert.equal(afterCross.tickCount, 15);
  assert.equal(afterCross.crossCount, 1);
  assert.equal(afterCross.canvasStage, 3); // Canvas stage is NEVER wiped!
  assert.equal(afterCross.bestClearRun, 15);
  assert.equal(afterCross.currentClearRun, 0);
  assert.equal(afterCross.triggerInsightCount, 1);
});

test('Pigment Drops reward calculator awards points accurately', () => {
  const tickLog = makeLog(1, 'tick');
  const crossWithTrigger = makeLog(2, 'cross', { triggerTag: 'boredom' });
  const crossWithoutReflection = makeLog(3, 'cross', {
    triggerTag: null,
    note: '   ',
  });
  const deletedTick = makeLog(4, 'tick', { deletedAt: 1_700_000_005_000 });

  assert.equal(calculatePigmentDropsForLog(tickLog), PIGMENT_REWARDS.TICK);
  assert.equal(
    calculatePigmentDropsForLog(crossWithTrigger),
    PIGMENT_REWARDS.CROSS_TRIGGER_REFLECTION
  );
  assert.equal(calculatePigmentDropsForLog(crossWithoutReflection), 0);
  assert.equal(calculatePigmentDropsForLog(deletedTick), 0);

  const surfedSession: UrgeSession = {
    id: 'urge_1',
    habitId: 'preset_no_porn',
    toolUsed: 'breath_canvas',
    durationSec: 60,
    outcome: 'surfed',
    createdAt: 1_700_000_000_000,
    revision: 1,
    updatedAt: 1_700_000_000_000,
  };
  const pausedSession: UrgeSession = {
    ...surfedSession,
    id: 'urge_2',
    outcome: 'paused',
  };
  assert.equal(
    calculatePigmentDropsForSession(surfedSession),
    PIGMENT_REWARDS.URGE_SESSION_SURFED
  );
  assert.equal(calculatePigmentDropsForSession(pausedSession), 0);

  const affirmation: Affirmation = {
    id: 'aff_1',
    habitId: 'preset_no_porn',
    textContent: 'Clear mornings beat 5 minutes of fog.',
    audioFileName: null,
    audioDurationMs: 0,
    isPinnedForSos: true,
    playCount: 0,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
  };
  assert.equal(
    calculatePigmentDropsForAffirmation(affirmation),
    PIGMENT_REWARDS.AFFIRMATION_SAVED
  );

  const total = calculateTotalPigmentDrops({
    logs: [tickLog, crossWithTrigger, crossWithoutReflection, deletedTick],
    urgeSessions: [surfedSession, pausedSession],
    affirmations: [affirmation],
  });
  // 10 + 5 + 0 + 0 + 15 + 0 + 8 = 38
  assert.equal(total, 38);
});

async function runRepositoryContractSuite(
  name: string,
  createExecutor: () => { executor: SqlExecutor; cleanup?: () => void }
) {
  await test(`Repository contract suite (${name})`, async () => {
    const { executor, cleanup } = createExecutor();
    try {
      await initializeDatabasePragmas(executor, { enableWal: false });
      const schemaVersion = await runMigrations(executor);
      assert.equal(schemaVersion, 1);
      // Re-running migrations must be idempotent
      const secondRunVersion = await runMigrations(executor);
      assert.equal(secondRunVersion, 1);

      const repo: HabitRepository = new SqliteHabitRepository(executor);

      // 1. Default preset habit seeding (idempotent)
      const seeded = await repo.seedDefaultPresets(1_700_000_000_000);
      assert.equal(seeded.length, 3);
      assert.deepEqual(
        seeded.map((h) => h.title),
        ['No Porn', 'Anti-Procrastination', 'Smoke-Free']
      );

      const reSeeded = await repo.seedDefaultPresets(1_700_000_005_000);
      assert.equal(reSeeded.length, 3);

      // 2. Tick / Cross upsert + revision bump + monthly query
      const firstTick = await repo.upsertDailyLog({
        habitId: 'preset_no_porn',
        logDate: '2026-12-01',
        status: 'tick',
        updatedAt: 1_700_000_001_000,
      });
      assert.equal(firstTick.id, 'preset_no_porn_2026-12-01');
      assert.equal(firstTick.status, 'tick');
      assert.equal(firstTick.revision, 1);

      const updatedToCross = await repo.upsertDailyLog({
        habitId: 'preset_no_porn',
        logDate: '2026-12-01',
        status: 'cross',
        urgeIntensity: 4,
        triggerTag: 'late_night',
        note: 'Phone in bed',
        updatedAt: 1_700_000_002_000,
      });
      assert.equal(updatedToCross.status, 'cross');
      assert.equal(updatedToCross.revision, 2);
      assert.equal(updatedToCross.triggerTag, 'late_night');

      await repo.upsertDailyLog({
        habitId: 'preset_no_porn',
        logDate: '2026-12-02',
        status: 'tick',
        updatedAt: 1_700_000_003_000,
      });
      await repo.upsertDailyLog({
        habitId: 'preset_no_porn',
        logDate: '2026-11-30',
        status: 'tick',
        updatedAt: 1_700_000_000_500,
      });

      const decLogs = await repo.getMonthlyLogs('2026-12', 'preset_no_porn');
      assert.equal(decLogs.length, 2);
      assert.deepEqual(
        decLogs.map((l) => l.logDate),
        ['2026-12-01', '2026-12-02']
      );

      // 3. Soft-delete tombstone behavior for logs & habits
      await repo.softDeleteDailyLog(
        'preset_no_porn',
        '2026-12-01',
        1_700_000_004_000
      );
      const visibleAfterDelete = await repo.getMonthlyLogs(
        '2026-12',
        'preset_no_porn'
      );
      assert.equal(visibleAfterDelete.length, 1);
      const tombstone = await repo.getDailyLog(
        'preset_no_porn',
        '2026-12-01',
        true
      );
      assert.ok(tombstone);
      assert.equal(tombstone.deletedAt, 1_700_000_004_000);
      assert.equal(tombstone.revision, 3);

      // Re-stamping a soft-deleted date revives it cleanly
      const revived = await repo.upsertDailyLog({
        habitId: 'preset_no_porn',
        logDate: '2026-12-01',
        status: 'tick',
        updatedAt: 1_700_000_005_000,
      });
      assert.equal(revived.deletedAt, null);
      assert.equal(revived.revision, 4);

      await repo.softDeleteHabit('preset_smoke_free', 1_700_000_006_000);
      const activeHabits = await repo.listHabits();
      assert.equal(activeHabits.length, 2);
      const allWithTombstones = await repo.listHabits({ includeDeleted: true });
      assert.equal(allWithTombstones.length, 3);
      const deletedHabit = await repo.getHabitById('preset_smoke_free', true);
      assert.equal(deletedHabit?.deletedAt, 1_700_000_006_000);

      // 4. Affirmations, Companion State, Urge Sessions, Sync Meta
      await repo.upsertAffirmation({
        id: 'aff_sos_1',
        habitId: 'preset_no_porn',
        textContent: 'I protect my morning clarity.',
        audioFileName: null,
        audioDurationMs: 0,
        isPinnedForSos: true,
        playCount: 0,
        revision: 1,
        updatedAt: 1_700_000_007_000,
        deletedAt: null,
      });
      const pinned = await repo.listAffirmations({ pinnedOnly: true });
      assert.equal(pinned.length, 1);
      assert.equal(pinned[0]?.textContent, 'I protect my morning clarity.');

      const companion = await repo.getCompanionState(1_700_000_008_000);
      assert.equal(companion.petName, 'Pip');
      assert.equal(companion.moodState, 'calm');

      await repo.recordUrgeSession({
        id: 'urge_s1',
        habitId: 'preset_no_porn',
        toolUsed: 'breath_canvas',
        durationSec: 60,
        outcome: 'surfed',
        createdAt: 1_700_000_009_000,
        revision: 1,
        updatedAt: 1_700_000_009_000,
      });
      const sessions = await repo.listUrgeSessions('preset_no_porn');
      assert.equal(sessions.length, 1);
      assert.equal(sessions[0]?.outcome, 'surfed');

      await repo.setSyncMeta('head_revision', '42');
      assert.equal(await repo.getSyncMeta('head_revision'), '42');
    } finally {
      cleanup?.();
    }
  });
}

test('Repository runs identically on InMemorySqlExecutor and real node:sqlite', async () => {
  const memPragmas = new InMemorySqlExecutor();
  await initializeDatabasePragmas(memPragmas, {
    encryptionKey: "dev'secret",
    enableWal: true,
  });
  assert.deepEqual(memPragmas.pragmasExecuted, [
    "PRAGMA key = 'dev''secret';",
    "PRAGMA journal_mode = 'wal';",
    'PRAGMA foreign_keys = ON;',
  ]);

  await runRepositoryContractSuite('InMemorySqlExecutor', () => ({
    executor: new InMemorySqlExecutor(),
  }));

  await runRepositoryContractSuite('NodeSqliteExecutor', () => {
    const exec = new NodeSqliteExecutor();
    return {
      executor: exec,
      cleanup: () => exec.close(),
    };
  });
});

test('FastStore persists UI preferences and cached hero stats with in-memory fallback', () => {
  const store = createFastStore(new InMemoryKeyValueBackend());
  assert.equal(store.getThemeMode(), 'daylight');
  assert.equal(store.getActiveHabitFilter(), 'all');
  assert.equal(store.getCachedHeroStats(), null);
  assert.equal(store.isOnboardingComplete(), false);

  store.setThemeMode('twilight');
  store.setActiveHabitFilter('preset_no_porn');
  store.setOnboardingComplete(true);
  store.setCachedHeroStats({
    tickCount: 12,
    crossCount: 1,
    winPercentage: 92,
    currentClearRun: 5,
    bestClearRun: 7,
    canvasStage: 2,
    triggerInsightCount: 1,
  });

  assert.equal(store.getThemeMode(), 'twilight');
  assert.equal(store.getActiveHabitFilter(), 'preset_no_porn');
  assert.equal(store.isOnboardingComplete(), true);
  assert.equal(store.getCachedHeroStats()?.canvasStage, 2);

  // Default createFastStore() in Node falls back gracefully without throwing
  const autoStore = createFastStore();
  autoStore.setThemeMode('twilight');
  assert.equal(autoStore.getThemeMode(), 'twilight');
});

test('Theme tokens expose complete Daylight Studio and Twilight Sketchbook palettes', () => {
  assert.equal(DAYLIGHT_PALETTE.paper, '#F9F4EA');
  assert.equal(DAYLIGHT_PALETTE.emerald, '#2E8B6E');
  assert.equal(DAYLIGHT_PALETTE.terracotta, '#D16B54');
  assert.equal(TWILIGHT_PALETTE.paper, '#1C1B24');
  assert.equal(TWILIGHT_PALETTE.shieldIndigo, '#5E81AC');
  assert.equal(getThemePalette('daylight'), DAYLIGHT_PALETTE);
  assert.equal(getThemePalette('twilight'), TWILIGHT_PALETTE);
});
