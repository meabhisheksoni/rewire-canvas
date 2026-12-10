import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import {
  InMemoryKeyValueBackend,
  SqliteHabitRepository,
  createFastStore,
  type SqlBindValue,
  type SqlExecutor,
} from '../db/index.ts';
import {
  createInitialOnboardingState,
  finalizeOnboarding,
  setCompanionName,
  setFirstAffirmationText,
  setPrivacyAccepted,
  togglePresetTrack,
} from '../modules/onboarding/onboardingFlow.ts';
import {
  completeSosSurfed,
  createSosSessionState,
} from '../modules/sos/sosEngine.ts';
import { completeGameSession } from '../modules/games/gamesEngine.ts';
import {
  GoogleDriveAppDataClient,
  type FetchLike,
} from '../modules/sync/googleDriveAppData.ts';
import { AppController } from '../state/appController.ts';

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
    await this.exec('BEGIN');
    try {
      const value = await fn();
      await this.exec('COMMIT');
      return value;
    } catch (err) {
      await this.exec('ROLLBACK');
      throw err;
    }
  }
}

function createMockDriveFetch() {
  const files = new Map<string, { id: string; name: string; body: string }>();
  let seq = 1;

  const fetchFn: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    if (method === 'GET' && url.includes('spaces=appDataFolder') && !url.includes('alt=media')) {
      const list = Array.from(files.values()).map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: 'application/json',
        modifiedTime: '2026-12-10T21:00:00.000Z',
        size: String(f.body.length),
      }));
      return {
        ok: true,
        status: 200,
        json: async () => ({ files: list }),
        text: async () => JSON.stringify({ files: list }),
      };
    }

    if (method === 'GET' && url.includes('alt=media')) {
      const id = url.split('/files/')[1]?.split('?')[0] ?? '';
      const found = files.get(id);
      return {
        ok: Boolean(found),
        status: found ? 200 : 404,
        json: async () => JSON.parse(found?.body ?? '{}'),
        text: async () => found?.body ?? '',
      };
    }

    if (method === 'POST' || method === 'PATCH') {
      const rawBody = typeof init?.body === 'string' ? init.body : '';
      const parts = Array.from(
        rawBody.matchAll(/Content-Type: application\/octet-stream[^\r\n]*\r\n\r\n([\s\S]*?)\r\n--/g)
      );
      const payloadStr = parts.length > 0 ? parts[parts.length - 1]![1]! : rawBody;
      const id = method === 'PATCH'
        ? url.split('/files/')[1]?.split('?')[0] ?? `file_${seq++}`
        : `file_${seq++}`;
      files.set(id, { id, name: 'rewire_snapshot_v1.enc', body: payloadStr });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id, name: 'rewire_snapshot_v1.enc' }),
        text: async () => JSON.stringify({ id, name: 'rewire_snapshot_v1.enc' }),
      };
    }

    if (method === 'DELETE') {
      const id = url.split('/files/')[1]?.split('?')[0] ?? '';
      files.delete(id);
      return { ok: true, status: 204, json: async () => ({}), text: async () => '' };
    }

    return { ok: false, status: 400, json: async () => ({}), text: async () => 'bad request' };
  };

  return { fetchFn, files };
}

test('End-to-end Rewire Canvas journey: Onboarding -> Tick/Cross -> SOS -> MicroGame -> AES-256-GCM Drive Sync & Restore', async () => {
  const executor = new NodeSqliteExecutor();
  const repo = new SqliteHabitRepository(executor);
  const fastStore = createFastStore(new InMemoryKeyValueBackend());
  let clock = 1_765_400_000_000;

  const controller = new AppController({
    repo,
    fastStore,
    executor,
    nowFn: () => (clock += 1000),
    todayIso: '2026-12-10',
  });

  // 1. Fresh boot -> onboarding incomplete
  const boot = await controller.bootstrap();
  assert.equal(boot.initialized, true);
  assert.equal(boot.onboardingCompleted, false);

  // 2. Zero-account onboarding -> porn is pre-selected, add procrastination, name Pip, pin affirmation
  let ob = createInitialOnboardingState();
  ob = setPrivacyAccepted(ob, true);
  ob = togglePresetTrack(ob, 'procrastination');
  ob = setCompanionName(ob, 'Pip');
  ob = setFirstAffirmationText(ob, 'I surf every wave for 60 seconds and protect my clarity.');

  const payload = finalizeOnboarding(ob, clock);
  const afterOb = await controller.completeOnboarding(payload);
  assert.equal(afterOb.onboardingCompleted, true);
  assert.equal(afterOb.habits.length, 2);
  assert.equal(afterOb.affirmations.length, 1);
  assert.equal(afterOb.affirmations[0]?.isPinnedForSos, true);
  assert.equal(afterOb.companion.petName, 'Pip');

  const pornHabitId = afterOb.habits[0]!.id;

  // 3. Stamp 3 consecutive ✓ days -> advances Canvas Stage 0 -> 1 & Pip cheers
  await controller.stampDay({ habitId: pornHabitId, logDate: '2026-12-01', status: 'tick' });
  await controller.stampDay({ habitId: pornHabitId, logDate: '2026-12-02', status: 'tick' });
  const after3Ticks = await controller.stampDay({
    habitId: pornHabitId,
    logDate: '2026-12-03',
    status: 'tick',
  });

  assert.equal(after3Ticks.monthlyStats.tickCount, 3);
  assert.equal(after3Ticks.monthlyStats.canvasStage, 1);
  assert.equal(after3Ticks.companion.moodState, 'cheering');
  assert.equal(after3Ticks.companion.xp, 30);

  // 4. Stamp ✗ on Day 4 with late_night trigger -> zero-shame comforting mood, preserves ticks & Stage 1
  const afterCross = await controller.stampDay({
    habitId: pornHabitId,
    logDate: '2026-12-04',
    status: 'cross',
    urgeIntensity: 4,
    triggerTag: 'late_night',
    note: 'Felt tired at 11pm',
  });

  assert.equal(afterCross.monthlyStats.tickCount, 3);
  assert.equal(afterCross.monthlyStats.crossCount, 1);
  assert.equal(afterCross.monthlyStats.winPercentage, 75);
  assert.equal(afterCross.monthlyStats.canvasStage, 1);
  assert.equal(afterCross.companion.moodState, 'comforting');
  assert.equal(afterCross.companion.xp, 35); // +5 trigger insight drops

  // 5. SOS Urge Shield + Bubble Pop micro-game completion
  const sosState = createSosSessionState({ habitId: pornHabitId, triggerTag: 'late_night' });
  const sosDone = completeSosSurfed(sosState, { toolUsed: 'sos_affirmation', now: clock });
  await controller.resolveSosSession(sosDone);

  const gameDone = completeGameSession({
    gameId: 'bubble_pop',
    habitId: pornHabitId,
    elapsedSec: 60,
    completedFullRound: true,
    score: 24,
    now: clock,
  });
  const afterGame = await controller.completeMicroGame(gameDone);
  assert.equal(afterGame.urgeSessions.length, 2);
  assert.ok(afterGame.companion.xp >= 75);

  // 6. Theme toggle persists in FastStore
  const twilight = controller.toggleTheme();
  assert.equal(twilight.themeMode, 'twilight');
  assert.equal(fastStore.getThemeMode(), 'twilight');

  // 7. Encrypt + upload to mocked Google Drive appDataFolder -> restore into fresh DB
  const { fetchFn } = createMockDriveFetch();
  const driveClient = new GoogleDriveAppDataClient({
    getAccessToken: async () => 'mock-oauth-token',
    fetchFn,
  });
  const vaultKey = { mode: 'passphrase' as const, passphrase: 'studio-secret-passphrase' };

  await controller.backupWithDriveClient(driveClient, vaultKey, 'user@example.com');

  const freshExecutor = new NodeSqliteExecutor();
  const freshRepo = new SqliteHabitRepository(freshExecutor);
  const freshFastStore = createFastStore(new InMemoryKeyValueBackend());
  const freshController = new AppController({
    repo: freshRepo,
    fastStore: freshFastStore,
    executor: freshExecutor,
    todayIso: '2026-12-10',
  });
  await freshController.bootstrap();
  const restored = await freshController.restoreWithDriveClient(driveClient, vaultKey);
  assert.equal(restored, true);

  const freshState = freshController.getState();
  assert.equal(freshState.onboardingCompleted, true);
  assert.equal(freshState.habits.length, 2);
  assert.equal(freshState.monthLogs.length, 4);
  assert.equal(freshState.monthlyStats.tickCount, 3);
  assert.equal(freshState.monthlyStats.crossCount, 1);
  assert.equal(freshState.affirmations.length, 1);
  assert.equal(freshState.urgeSessions.length, 2);
  assert.equal(freshState.companion.xp, afterGame.companion.xp);
});
