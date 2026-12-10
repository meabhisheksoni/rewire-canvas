import type { FastStore } from '../db/fastStore.ts';
import type { HabitRepository } from '../db/repository.ts';
import { runMigrations, type SqlExecutor } from '../db/schema.ts';
import {
  calculateMonthlyStats,
  stampDailyLog,
} from '../modules/core/resilience.ts';
import type {
  Affirmation,
  CompanionMood,
  CompanionState,
  DailyLog,
  Habit,
  LogStatus,
  MonthlyStats,
  SyncMetaRecord,
  TriggerTag,
  UrgeSession,
} from '../modules/core/types.ts';
import type { ThemeMode } from '../theme/tokens.ts';
import {
  buildShareCanvasSummary,
  type ShareCanvasSummary,
} from '../modules/calendar/calendarGrid.ts';
import {
  applyCompanionEvent,
  createInitialCompanionState,
  evaluateAbsenceWelcome,
  unlockStudioItem,
  type AbsenceWelcomeResult,
} from '../modules/companion/companionEngine.ts';
import type { PersonalAffirmation } from '../modules/affirmations/affirmationsLogic.ts';
import type { SosCompletionResult } from '../modules/sos/sosEngine.ts';
import type { CompletedGameResult } from '../modules/games/gamesEngine.ts';
import type { OnboardingCompletionPayload } from '../modules/onboarding/onboardingFlow.ts';
import type { SyncSnapshot } from '../modules/sync/mergeEngine.ts';
import {
  decryptJsonPayload,
  encryptJsonPayload,
  type VaultKeyInput,
} from '../modules/sync/cryptoVault.ts';
import {
  GoogleDriveAppDataClient,
  syncSnapshotWithGoogleDrive,
  type BackupSyncResult,
} from '../modules/sync/googleDriveAppData.ts';
import type {
  DriveConnectionStatus,
  LocalVaultStats,
} from '../modules/sync/SyncVaultScreen.tsx';

export interface AppRuntimeState {
  initialized: boolean;
  onboardingCompleted: boolean;
  themeMode: ThemeMode;
  yearMonth: string;
  todayIso: string;
  activeHabitFilter: string;
  habits: Habit[];
  monthLogs: DailyLog[];
  allLogs: DailyLog[];
  affirmations: PersonalAffirmation[];
  companion: CompanionState;
  welcome: AbsenceWelcomeResult | null;
  urgeSessions: UrgeSession[];
  monthlyStats: MonthlyStats;
  shareSummary: ShareCanvasSummary;
  localStats: LocalVaultStats;
  driveStatus: DriveConnectionStatus;
}

export function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalYearMonth(date = new Date()): string {
  return getLocalIsoDate(date).slice(0, 7);
}

export class AppController {
  private readonly repo: HabitRepository;
  private readonly fastStore: FastStore;
  private readonly executor: SqlExecutor;
  private readonly nowFn: () => number;
  private state: AppRuntimeState;

  constructor(params: {
    repo: HabitRepository;
    fastStore: FastStore;
    executor: SqlExecutor;
    nowFn?: () => number;
    todayIso?: string;
  }) {
    this.repo = params.repo;
    this.fastStore = params.fastStore;
    this.executor = params.executor;
    this.nowFn = params.nowFn ?? (() => Date.now());

    const initialToday = params.todayIso ?? getLocalIsoDate(new Date(this.nowFn()));
    const initialMonth = initialToday.slice(0, 7);
    const companion = createInitialCompanionState(this.nowFn());

    this.state = {
      initialized: false,
      onboardingCompleted: this.fastStore.isOnboardingComplete(),
      themeMode: this.fastStore.getThemeMode(),
      yearMonth: initialMonth,
      todayIso: initialToday,
      activeHabitFilter: this.fastStore.getActiveHabitFilter(),
      habits: [],
      monthLogs: [],
      allLogs: [],
      affirmations: [],
      companion,
      welcome: null,
      urgeSessions: [],
      monthlyStats: calculateMonthlyStats([]),
      shareSummary: buildShareCanvasSummary({
        yearMonth: initialMonth,
        habits: [],
        logs: [],
        activeHabitFilter: 'all',
        themeMode: this.fastStore.getThemeMode(),
      }),
      localStats: {
        habitsCount: 0,
        dailyLogsCount: 0,
        affirmationsCount: 0,
        voiceMemosCount: 0,
        urgeSessionsCount: 0,
      },
      driveStatus: {
        connected: false,
        accountEmail: null,
        lastSyncEpoch: null,
      },
    };
  }

  getState(): AppRuntimeState {
    return this.state;
  }

  async bootstrap(): Promise<AppRuntimeState> {
    await runMigrations(this.executor);
    return this.refreshFromPersistence(true);
  }

  async refreshFromPersistence(evaluateWelcome = false): Promise<AppRuntimeState> {
    const now = this.nowFn();
    const habits = await this.repo.listHabits({ includeArchived: false });
    const allLogs = await this.repo.getLogsInRange('1970-01-01', '2999-12-31');
    const monthLogs = allLogs.filter((l) => l.logDate.startsWith(this.state.yearMonth));
    const affirmations = (await this.repo.listAffirmations()) as PersonalAffirmation[];
    const companion = await this.repo.getCompanionState(now);
    const urgeSessions = await this.repo.listUrgeSessions();

    const onboardingFlag =
      this.fastStore.isOnboardingComplete() || habits.length > 0;
    if (onboardingFlag && !this.fastStore.isOnboardingComplete()) {
      this.fastStore.setOnboardingComplete(true);
    }

    const filteredMonthLogs =
      this.state.activeHabitFilter === 'all'
        ? monthLogs
        : monthLogs.filter((l) => l.habitId === this.state.activeHabitFilter);

    const monthlyStats = calculateMonthlyStats(filteredMonthLogs);
    this.fastStore.setCachedHeroStats(monthlyStats);

    const lastSyncRaw = await this.repo.getSyncMeta('last_sync_epoch');
    const accountEmail = await this.repo.getSyncMeta('drive_account_email');

    const welcome = evaluateWelcome
      ? evaluateAbsenceWelcome(companion.updatedAt, now)
      : this.state.welcome;

    const shareSummary = buildShareCanvasSummary({
      yearMonth: this.state.yearMonth,
      habits,
      logs: monthLogs,
      activeHabitFilter: this.state.activeHabitFilter,
      themeMode: this.state.themeMode,
    });

    this.state = {
      ...this.state,
      initialized: true,
      onboardingCompleted: onboardingFlag,
      habits,
      monthLogs,
      allLogs,
      affirmations,
      companion,
      welcome,
      urgeSessions,
      monthlyStats,
      shareSummary,
      localStats: {
        habitsCount: habits.length,
        dailyLogsCount: allLogs.length,
        affirmationsCount: affirmations.length,
        voiceMemosCount: affirmations.filter((a) => Boolean(a.audioFileName)).length,
        urgeSessionsCount: urgeSessions.length,
      },
      driveStatus: {
        connected: Boolean(accountEmail) || Boolean(lastSyncRaw),
        accountEmail,
        lastSyncEpoch: lastSyncRaw ? Number(lastSyncRaw) : null,
      },
    };

    return this.state;
  }

  async completeOnboarding(
    payload: OnboardingCompletionPayload
  ): Promise<AppRuntimeState> {
    for (const habit of payload.habits) {
      await this.repo.upsertHabit(habit);
    }
    await this.repo.saveCompanionState(payload.companionState);
    await this.repo.upsertAffirmation(payload.initialAffirmation);
    this.fastStore.setOnboardingComplete(true);
    this.fastStore.setActiveHabitFilter('all');
    this.state = {
      ...this.state,
      onboardingCompleted: true,
      activeHabitFilter: 'all',
    };
    return this.refreshFromPersistence(false);
  }

  async stampDay(input: {
    habitId: string;
    logDate: string;
    status: LogStatus;
    urgeIntensity?: number;
    triggerTag?: TriggerTag | null;
    note?: string | null;
  }): Promise<AppRuntimeState> {
    const now = this.nowFn();
    const existing = await this.repo.getDailyLog(input.habitId, input.logDate);

    const savedLog = await this.repo.upsertDailyLog({
      habitId: input.habitId,
      logDate: input.logDate,
      status: input.status,
      urgeIntensity: input.urgeIntensity ?? 0,
      triggerTag: input.triggerTag ?? null,
      note: input.note ?? null,
      updatedAt: now,
    });

    // Apply non-destructive domain check via stampDailyLog helper
    stampDailyLog(this.state.monthLogs, savedLog);

    if (!existing) {
      const transition = applyCompanionEvent(
        this.state.companion,
        input.status === 'tick'
          ? { type: 'DAY_TICK_STAMPED', now }
          : {
              type: 'DAY_CROSS_STAMPED',
              hasReflection: Boolean(input.triggerTag || input.note),
              now,
            }
      );
      await this.repo.saveCompanionState(transition.state);
    } else {
      const transition = applyCompanionEvent(this.state.companion, {
        type: 'USER_TAPPED_PIP',
        now,
      });
      await this.repo.saveCompanionState({
        ...transition.state,
        moodState: input.status === 'tick' ? 'cheering' : 'comforting',
      });
    }

    return this.refreshFromPersistence(false);
  }

  async clearDay(habitId: string, logDate: string): Promise<AppRuntimeState> {
    await this.repo.softDeleteDailyLog(habitId, logDate, this.nowFn());
    return this.refreshFromPersistence(false);
  }

  async saveAffirmation(
    affirmation: PersonalAffirmation,
    isNew: boolean
  ): Promise<AppRuntimeState> {
    const now = this.nowFn();
    await this.repo.upsertAffirmation(affirmation as Affirmation);
    if (isNew) {
      const transition = applyCompanionEvent(this.state.companion, {
        type: 'AFFIRMATION_CREATED',
        now,
      });
      await this.repo.saveCompanionState(transition.state);
    }
    return this.refreshFromPersistence(false);
  }

  async deleteAffirmation(affirmation: PersonalAffirmation): Promise<AppRuntimeState> {
    await this.repo.softDeleteAffirmation(affirmation.id, this.nowFn());
    return this.refreshFromPersistence(false);
  }

  async resolveSosSession(result: SosCompletionResult): Promise<AppRuntimeState> {
    const now = this.nowFn();
    await this.repo.recordUrgeSession(result.urgeSession);
    const transition = applyCompanionEvent(
      this.state.companion,
      result.urgeSession.outcome === 'surfed'
        ? { type: 'SOS_SURFED_WIN', now }
        : result.urgeSession.outcome === 'relapsed'
          ? { type: 'DAY_CROSS_STAMPED', hasReflection: Boolean(result.state.triggerTag), now }
          : { type: 'RETURNED_TO_CANVAS', now }
    );
    await this.repo.saveCompanionState(transition.state);
    return this.refreshFromPersistence(false);
  }

  async completeMicroGame(result: CompletedGameResult): Promise<AppRuntimeState> {
    const now = this.nowFn();
    await this.repo.recordUrgeSession(result.session);
    const transition = applyCompanionEvent(this.state.companion, {
      type: result.session.outcome === 'surfed' ? 'SOS_SURFED_WIN' : 'RETURNED_TO_CANVAS',
      now,
    });
    const extraDrops = Math.max(0, result.pigmentDropsAwarded - transition.xpAwarded);
    await this.repo.saveCompanionState({
      ...transition.state,
      xp: transition.state.xp + extraDrops,
    });
    return this.refreshFromPersistence(false);
  }

  async unlockStudioCosmetic(itemId: string): Promise<AppRuntimeState> {
    const unlocked = unlockStudioItem(
      this.state.companion,
      itemId,
      this.nowFn()
    );
    if (unlocked.unlocked) {
      await this.repo.saveCompanionState(unlocked.state);
    }
    return this.refreshFromPersistence(false);
  }

  async setPipMood(mood: CompanionMood): Promise<AppRuntimeState> {
    const updated: CompanionState = {
      ...this.state.companion,
      moodState: mood,
      revision: this.state.companion.revision + 1,
      updatedAt: this.nowFn(),
    };
    await this.repo.saveCompanionState(updated);
    return this.refreshFromPersistence(false);
  }

  toggleTheme(): AppRuntimeState {
    const nextMode: ThemeMode =
      this.state.themeMode === 'daylight' ? 'twilight' : 'daylight';
    this.fastStore.setThemeMode(nextMode);
    this.state = {
      ...this.state,
      themeMode: nextMode,
      shareSummary: buildShareCanvasSummary({
        yearMonth: this.state.yearMonth,
        habits: this.state.habits,
        logs: this.state.monthLogs,
        activeHabitFilter: this.state.activeHabitFilter,
        themeMode: nextMode,
      }),
    };
    return this.state;
  }

  setHabitFilter(habitIdOrAll: string): AppRuntimeState {
    this.fastStore.setActiveHabitFilter(habitIdOrAll);
    const filteredMonthLogs =
      habitIdOrAll === 'all'
        ? this.state.monthLogs
        : this.state.monthLogs.filter((l) => l.habitId === habitIdOrAll);
    const monthlyStats = calculateMonthlyStats(filteredMonthLogs);
    this.fastStore.setCachedHeroStats(monthlyStats);

    this.state = {
      ...this.state,
      activeHabitFilter: habitIdOrAll,
      monthlyStats,
      shareSummary: buildShareCanvasSummary({
        yearMonth: this.state.yearMonth,
        habits: this.state.habits,
        logs: this.state.monthLogs,
        activeHabitFilter: habitIdOrAll,
        themeMode: this.state.themeMode,
      }),
    };
    return this.state;
  }

  setYearMonth(nextYearMonth: string): AppRuntimeState {
    const monthLogs = this.state.allLogs.filter((l) =>
      l.logDate.startsWith(nextYearMonth)
    );
    const filteredMonthLogs =
      this.state.activeHabitFilter === 'all'
        ? monthLogs
        : monthLogs.filter((l) => l.habitId === this.state.activeHabitFilter);
    const monthlyStats = calculateMonthlyStats(filteredMonthLogs);
    this.state = {
      ...this.state,
      yearMonth: nextYearMonth,
      monthLogs,
      monthlyStats,
      shareSummary: buildShareCanvasSummary({
        yearMonth: nextYearMonth,
        habits: this.state.habits,
        logs: monthLogs,
        activeHabitFilter: this.state.activeHabitFilter,
        themeMode: this.state.themeMode,
      }),
    };
    return this.state;
  }

  async buildSyncSnapshot(deviceId = 'local-device'): Promise<SyncSnapshot> {
    const habits = await this.repo.listHabits({
      includeArchived: true,
      includeDeleted: true,
    });
    const dailyLogs = await this.repo.getLogsInRange(
      '1970-01-01',
      '2999-12-31',
      undefined,
      true
    );
    const affirmations = await this.repo.listAffirmations({
      includeDeleted: true,
    });
    const companionState = await this.repo.getCompanionState(this.nowFn());
    const urgeSessions = await this.repo.listUrgeSessions();

    return {
      schemaVersion: 1,
      exportedAt: this.nowFn(),
      deviceId,
      habits,
      dailyLogs,
      affirmations,
      companionState,
      urgeSessions,
    };
  }

  async applyMergedSnapshot(snapshot: SyncSnapshot): Promise<AppRuntimeState> {
    for (const habit of snapshot.habits) {
      await this.repo.upsertHabit(habit);
    }
    for (const log of snapshot.dailyLogs) {
      await this.repo.upsertDailyLog({
        habitId: log.habitId,
        logDate: log.logDate,
        status: log.status,
        urgeIntensity: log.urgeIntensity,
        triggerTag: log.triggerTag,
        note: log.note,
        updatedAt: log.updatedAt,
      });
      if (log.deletedAt !== null) {
        await this.repo.softDeleteDailyLog(log.habitId, log.logDate, log.deletedAt);
      }
    }
    for (const aff of snapshot.affirmations) {
      await this.repo.upsertAffirmation(aff);
    }
    if (snapshot.companionState) {
      await this.repo.saveCompanionState(snapshot.companionState);
    }
    for (const session of snapshot.urgeSessions) {
      await this.repo.recordUrgeSession(session);
    }
    return this.refreshFromPersistence(false);
  }

  async exportBackupJson(): Promise<string> {
    const snapshot = await this.buildSyncSnapshot();
    return JSON.stringify(snapshot, null, 2);
  }

  async backupWithDriveClient(
    client: GoogleDriveAppDataClient,
    keyInput: VaultKeyInput | Uint8Array,
    accountEmail?: string | null
  ): Promise<BackupSyncResult> {
    const localSnapshot = await this.buildSyncSnapshot();
    const result = await syncSnapshotWithGoogleDrive({
      client,
      localSnapshot,
      keyInput,
    });
    await this.applyMergedSnapshot(result.snapshot);
    const syncTime = this.nowFn();
    await this.repo.setSyncMeta('last_sync_epoch', String(syncTime));
    if (accountEmail) {
      await this.repo.setSyncMeta('drive_account_email', accountEmail);
    }
    await this.refreshFromPersistence(false);
    return result;
  }

  async restoreWithDriveClient(
    client: GoogleDriveAppDataClient,
    keyInput: VaultKeyInput | Uint8Array
  ): Promise<boolean> {
    const remote = await client.downloadSnapshotEnvelope();
    if (!remote) return false;
    const incoming = await decryptJsonPayload<SyncSnapshot>(
      remote.envelope,
      keyInput
    );
    await this.applyMergedSnapshot(incoming);
    await this.repo.setSyncMeta('last_sync_epoch', String(this.nowFn()));
    await this.refreshFromPersistence(false);
    return true;
  }

  async encryptAndUploadRawSnapshot(
    client: GoogleDriveAppDataClient,
    keyInput: VaultKeyInput | Uint8Array
  ): Promise<void> {
    const snapshot = await this.buildSyncSnapshot();
    const envelope = await encryptJsonPayload(snapshot, keyInput);
    await client.uploadSnapshotEnvelope(envelope);
  }

  async wipeLocalAndDriveData(
    includeDrive: boolean,
    client?: GoogleDriveAppDataClient
  ): Promise<AppRuntimeState> {
    if (includeDrive && client) {
      await client.purgeAllAppData();
    }
    await this.executor.exec(`
      DELETE FROM daily_logs;
      DELETE FROM affirmations;
      DELETE FROM urge_sessions;
      DELETE FROM habits;
      DELETE FROM companion_state;
      DELETE FROM sync_meta;
    `);
    this.fastStore.clearAll();
    this.state = {
      ...this.state,
      onboardingCompleted: false,
      activeHabitFilter: 'all',
      themeMode: 'daylight',
      driveStatus: {
        connected: false,
        accountEmail: null,
        lastSyncEpoch: null,
      },
    };
    return this.refreshFromPersistence(false);
  }

  async getSyncMeta(key: string): Promise<SyncMetaRecord | null> {
    const value = await this.repo.getSyncMeta(key);
    return value === null ? null : { key, value };
  }
}
