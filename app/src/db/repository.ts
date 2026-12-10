import { createDefaultPresetHabits } from '../modules/core/resilience.ts';
import type {
  Affirmation,
  CompanionMood,
  CompanionState,
  DailyLog,
  Habit,
  HabitCategory,
  LogStatus,
  TriggerTag,
  UrgeOutcome,
  UrgeSession,
  UrgeToolUsed,
} from '../modules/core/types.ts';
import type { SqlBindValue, SqlExecutor } from './schema.ts';

export interface UpsertDailyLogInput {
  habitId: string;
  logDate: string;
  status: LogStatus;
  urgeIntensity?: number;
  triggerTag?: TriggerTag | null;
  note?: string | null;
  updatedAt?: number;
}

export interface HabitRepository {
  seedDefaultPresets(now?: number): Promise<Habit[]>;
  upsertHabit(habit: Habit): Promise<Habit>;
  getHabitById(id: string, includeDeleted?: boolean): Promise<Habit | null>;
  listHabits(options?: {
    includeArchived?: boolean;
    includeDeleted?: boolean;
  }): Promise<Habit[]>;
  softDeleteHabit(id: string, deletedAt?: number): Promise<void>;

  upsertDailyLog(input: UpsertDailyLogInput): Promise<DailyLog>;
  getDailyLog(
    habitId: string,
    logDate: string,
    includeDeleted?: boolean
  ): Promise<DailyLog | null>;
  getMonthlyLogs(
    yearMonth: string,
    habitId?: string,
    includeDeleted?: boolean
  ): Promise<DailyLog[]>;
  getLogsInRange(
    startDate: string,
    endDate: string,
    habitId?: string,
    includeDeleted?: boolean
  ): Promise<DailyLog[]>;
  softDeleteDailyLog(
    habitId: string,
    logDate: string,
    deletedAt?: number
  ): Promise<void>;

  upsertAffirmation(affirmation: Affirmation): Promise<Affirmation>;
  listAffirmations(options?: {
    habitId?: string;
    pinnedOnly?: boolean;
    includeDeleted?: boolean;
  }): Promise<Affirmation[]>;
  softDeleteAffirmation(id: string, deletedAt?: number): Promise<void>;

  getCompanionState(now?: number): Promise<CompanionState>;
  saveCompanionState(state: CompanionState): Promise<CompanionState>;

  recordUrgeSession(session: UrgeSession): Promise<UrgeSession>;
  listUrgeSessions(habitId?: string): Promise<UrgeSession[]>;

  getSyncMeta(key: string): Promise<string | null>;
  setSyncMeta(key: string, value: string): Promise<void>;
}

interface HabitRow {
  id: string;
  title: string;
  category: string;
  color_hex: string;
  icon_key: string;
  target_days: number;
  is_archived: number;
  revision: number;
  updated_at: number;
  deleted_at: number | null;
}

interface DailyLogRow {
  id: string;
  habit_id: string;
  log_date: string;
  status: string;
  urge_intensity: number;
  trigger_tag: string | null;
  note: string | null;
  revision: number;
  updated_at: number;
  deleted_at: number | null;
}

interface AffirmationRow {
  id: string;
  habit_id: string | null;
  text_content: string;
  audio_file_name: string | null;
  audio_duration_ms: number;
  is_pinned_for_sos: number;
  play_count: number;
  revision: number;
  updated_at: number;
  deleted_at: number | null;
}

interface CompanionStateRow {
  id: string;
  pet_name: string;
  species: string;
  xp: number;
  mood_state: string;
  unlocked_brushes_json: string;
  canvas_seed: number;
  revision: number;
  updated_at: number;
}

interface UrgeSessionRow {
  id: string;
  habit_id: string | null;
  tool_used: string;
  duration_sec: number;
  outcome: string;
  created_at: number;
  revision: number;
  updated_at: number;
}

interface SyncMetaRow {
  key: string;
  value: string;
}

function mapHabitRow(row: HabitRow): Habit {
  return {
    id: row.id,
    title: row.title,
    category: row.category as HabitCategory,
    colorHex: row.color_hex,
    iconKey: row.icon_key,
    targetDays: row.target_days,
    isArchived: row.is_archived === 1,
    revision: row.revision,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapDailyLogRow(row: DailyLogRow): DailyLog {
  return {
    id: row.id,
    habitId: row.habit_id,
    logDate: row.log_date,
    status: row.status as LogStatus,
    urgeIntensity: row.urge_intensity,
    triggerTag: row.trigger_tag as TriggerTag | null,
    note: row.note,
    revision: row.revision,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapAffirmationRow(row: AffirmationRow): Affirmation {
  return {
    id: row.id,
    habitId: row.habit_id,
    textContent: row.text_content,
    audioFileName: row.audio_file_name,
    audioDurationMs: row.audio_duration_ms,
    isPinnedForSos: row.is_pinned_for_sos === 1,
    playCount: row.play_count,
    revision: row.revision,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapCompanionRow(row: CompanionStateRow): CompanionState {
  let unlockedBrushes: string[] = ['charcoal', 'sage_ink'];
  try {
    const parsed = JSON.parse(row.unlocked_brushes_json);
    if (Array.isArray(parsed)) {
      unlockedBrushes = parsed.map(String);
    }
  } catch {
    unlockedBrushes = ['charcoal', 'sage_ink'];
  }
  return {
    id: row.id,
    petName: row.pet_name,
    species: row.species,
    xp: row.xp,
    moodState: row.mood_state as CompanionMood,
    unlockedBrushes,
    canvasSeed: row.canvas_seed,
    revision: row.revision,
    updatedAt: row.updated_at,
  };
}

function mapUrgeSessionRow(row: UrgeSessionRow): UrgeSession {
  return {
    id: row.id,
    habitId: row.habit_id,
    toolUsed: row.tool_used as UrgeToolUsed,
    durationSec: row.duration_sec,
    outcome: row.outcome as UrgeOutcome,
    createdAt: row.created_at,
    revision: row.revision,
    updatedAt: row.updated_at,
  };
}

export class SqliteHabitRepository implements HabitRepository {
  private readonly db: SqlExecutor;

  constructor(executor: SqlExecutor) {
    this.db = executor;
  }

  async seedDefaultPresets(now = Date.now()): Promise<Habit[]> {
    const presets = createDefaultPresetHabits(now);
    await this.db.transaction(async () => {
      for (const preset of presets) {
        await this.db.run(
          `INSERT OR IGNORE INTO habits (
            id, title, category, color_hex, icon_key, target_days, is_archived, revision, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            preset.id,
            preset.title,
            preset.category,
            preset.colorHex,
            preset.iconKey,
            preset.targetDays,
            preset.isArchived ? 1 : 0,
            preset.revision,
            preset.updatedAt,
            preset.deletedAt,
          ]
        );
      }
    });
    return this.listHabits();
  }

  async upsertHabit(habit: Habit): Promise<Habit> {
    await this.db.run(
      `INSERT INTO habits (
        id, title, category, color_hex, icon_key, target_days, is_archived, revision, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        category = excluded.category,
        color_hex = excluded.color_hex,
        icon_key = excluded.icon_key,
        target_days = excluded.target_days,
        is_archived = excluded.is_archived,
        revision = habits.revision + 1,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        habit.id,
        habit.title,
        habit.category,
        habit.colorHex,
        habit.iconKey,
        habit.targetDays,
        habit.isArchived ? 1 : 0,
        habit.revision,
        habit.updatedAt,
        habit.deletedAt,
      ]
    );
    const saved = await this.getHabitById(habit.id, true);
    if (!saved) {
      throw new Error(`Failed to reload habit "${habit.id}" after upsert.`);
    }
    return saved;
  }

  async getHabitById(
    id: string,
    includeDeleted = false
  ): Promise<Habit | null> {
    const sql = includeDeleted
      ? 'SELECT * FROM habits WHERE id = ?'
      : 'SELECT * FROM habits WHERE id = ? AND deleted_at IS NULL';
    const row = await this.db.getFirst<HabitRow>(sql, [id]);
    return row ? mapHabitRow(row) : null;
  }

  async listHabits(options?: {
    includeArchived?: boolean;
    includeDeleted?: boolean;
  }): Promise<Habit[]> {
    const clauses: string[] = [];
    if (!options?.includeDeleted) {
      clauses.push('deleted_at IS NULL');
    }
    if (!options?.includeArchived) {
      clauses.push('is_archived = 0');
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.db.getAll<HabitRow>(
      `SELECT * FROM habits ${where} ORDER BY updated_at ASC, id ASC`
    );
    return rows.map(mapHabitRow);
  }

  async softDeleteHabit(id: string, deletedAt = Date.now()): Promise<void> {
    await this.db.run(
      'UPDATE habits SET deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?',
      [deletedAt, deletedAt, id]
    );
  }

  async upsertDailyLog(input: UpsertDailyLogInput): Promise<DailyLog> {
    const id = `${input.habitId}_${input.logDate}`;
    const updatedAt = input.updatedAt ?? Date.now();
    const urgeIntensity = input.urgeIntensity ?? 0;
    const triggerTag = input.triggerTag ?? null;
    const note = input.note ?? null;

    await this.db.run(
      `INSERT INTO daily_logs (
        id, habit_id, log_date, status, urge_intensity, trigger_tag, note, revision, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, NULL)
      ON CONFLICT(habit_id, log_date) DO UPDATE SET
        status = excluded.status,
        urge_intensity = excluded.urge_intensity,
        trigger_tag = excluded.trigger_tag,
        note = excluded.note,
        revision = daily_logs.revision + 1,
        updated_at = excluded.updated_at,
        deleted_at = NULL`,
      [
        id,
        input.habitId,
        input.logDate,
        input.status,
        urgeIntensity,
        triggerTag,
        note,
        updatedAt,
      ]
    );

    const saved = await this.getDailyLog(input.habitId, input.logDate, true);
    if (!saved) {
      throw new Error(
        `Failed to reload daily_log for habit "${input.habitId}" on "${input.logDate}".`
      );
    }
    return saved;
  }

  async getDailyLog(
    habitId: string,
    logDate: string,
    includeDeleted = false
  ): Promise<DailyLog | null> {
    const sql = includeDeleted
      ? 'SELECT * FROM daily_logs WHERE habit_id = ? AND log_date = ?'
      : 'SELECT * FROM daily_logs WHERE habit_id = ? AND log_date = ? AND deleted_at IS NULL';
    const row = await this.db.getFirst<DailyLogRow>(sql, [habitId, logDate]);
    return row ? mapDailyLogRow(row) : null;
  }

  async getMonthlyLogs(
    yearMonth: string,
    habitId?: string,
    includeDeleted = false
  ): Promise<DailyLog[]> {
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      throw new Error(`Invalid yearMonth "${yearMonth}". Expected YYYY-MM.`);
    }
    return this.getLogsInRange(
      `${yearMonth}-01`,
      `${yearMonth}-31`,
      habitId,
      includeDeleted
    );
  }

  async getLogsInRange(
    startDate: string,
    endDate: string,
    habitId?: string,
    includeDeleted = false
  ): Promise<DailyLog[]> {
    const clauses = ['log_date >= ?', 'log_date <= ?'];
    const params: SqlBindValue[] = [startDate, endDate];

    if (habitId) {
      clauses.push('habit_id = ?');
      params.push(habitId);
    }
    if (!includeDeleted) {
      clauses.push('deleted_at IS NULL');
    }

    const rows = await this.db.getAll<DailyLogRow>(
      `SELECT * FROM daily_logs WHERE ${clauses.join(' AND ')} ORDER BY log_date ASC, habit_id ASC`,
      params
    );
    return rows.map(mapDailyLogRow);
  }

  async softDeleteDailyLog(
    habitId: string,
    logDate: string,
    deletedAt = Date.now()
  ): Promise<void> {
    await this.db.run(
      'UPDATE daily_logs SET deleted_at = ?, revision = revision + 1, updated_at = ? WHERE habit_id = ? AND log_date = ?',
      [deletedAt, deletedAt, habitId, logDate]
    );
  }

  async upsertAffirmation(affirmation: Affirmation): Promise<Affirmation> {
    await this.db.run(
      `INSERT INTO affirmations (
        id, habit_id, text_content, audio_file_name, audio_duration_ms, is_pinned_for_sos, play_count, revision, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        habit_id = excluded.habit_id,
        text_content = excluded.text_content,
        audio_file_name = excluded.audio_file_name,
        audio_duration_ms = excluded.audio_duration_ms,
        is_pinned_for_sos = excluded.is_pinned_for_sos,
        play_count = excluded.play_count,
        revision = affirmations.revision + 1,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        affirmation.id,
        affirmation.habitId,
        affirmation.textContent,
        affirmation.audioFileName,
        affirmation.audioDurationMs,
        affirmation.isPinnedForSos ? 1 : 0,
        affirmation.playCount,
        affirmation.revision,
        affirmation.updatedAt,
        affirmation.deletedAt,
      ]
    );
    const row = await this.db.getFirst<AffirmationRow>(
      'SELECT * FROM affirmations WHERE id = ?',
      [affirmation.id]
    );
    if (!row) {
      throw new Error(`Failed to reload affirmation "${affirmation.id}".`);
    }
    return mapAffirmationRow(row);
  }

  async listAffirmations(options?: {
    habitId?: string;
    pinnedOnly?: boolean;
    includeDeleted?: boolean;
  }): Promise<Affirmation[]> {
    const clauses: string[] = [];
    const params: SqlBindValue[] = [];
    if (!options?.includeDeleted) {
      clauses.push('deleted_at IS NULL');
    }
    if (options?.pinnedOnly) {
      clauses.push('is_pinned_for_sos = 1');
    }
    if (options?.habitId) {
      clauses.push('habit_id = ?');
      params.push(options.habitId);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.db.getAll<AffirmationRow>(
      `SELECT * FROM affirmations ${where} ORDER BY is_pinned_for_sos DESC, updated_at DESC`,
      params
    );
    return rows.map(mapAffirmationRow);
  }

  async softDeleteAffirmation(
    id: string,
    deletedAt = Date.now()
  ): Promise<void> {
    await this.db.run(
      'UPDATE affirmations SET deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?',
      [deletedAt, deletedAt, id]
    );
  }

  async getCompanionState(now = Date.now()): Promise<CompanionState> {
    const existing = await this.db.getFirst<CompanionStateRow>(
      'SELECT * FROM companion_state WHERE id = ?',
      ['primary']
    );
    if (existing) {
      return mapCompanionRow(existing);
    }
    const initial: CompanionState = {
      id: 'primary',
      petName: 'Pip',
      species: 'fox_brush',
      xp: 0,
      moodState: 'calm',
      unlockedBrushes: ['charcoal', 'sage_ink'],
      canvasSeed: 42,
      revision: 1,
      updatedAt: now,
    };
    return this.saveCompanionState(initial);
  }

  async saveCompanionState(state: CompanionState): Promise<CompanionState> {
    await this.db.run(
      `INSERT INTO companion_state (
        id, pet_name, species, xp, mood_state, unlocked_brushes_json, canvas_seed, revision, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        pet_name = excluded.pet_name,
        species = excluded.species,
        xp = excluded.xp,
        mood_state = excluded.mood_state,
        unlocked_brushes_json = excluded.unlocked_brushes_json,
        canvas_seed = excluded.canvas_seed,
        revision = companion_state.revision + 1,
        updated_at = excluded.updated_at`,
      [
        state.id,
        state.petName,
        state.species,
        state.xp,
        state.moodState,
        JSON.stringify(state.unlockedBrushes),
        state.canvasSeed,
        state.revision,
        state.updatedAt,
      ]
    );
    const saved = await this.db.getFirst<CompanionStateRow>(
      'SELECT * FROM companion_state WHERE id = ?',
      [state.id]
    );
    if (!saved) {
      throw new Error(`Failed to reload companion_state "${state.id}".`);
    }
    return mapCompanionRow(saved);
  }

  async recordUrgeSession(session: UrgeSession): Promise<UrgeSession> {
    await this.db.run(
      `INSERT INTO urge_sessions (
        id, habit_id, tool_used, duration_sec, outcome, created_at, revision, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        habit_id = excluded.habit_id,
        tool_used = excluded.tool_used,
        duration_sec = excluded.duration_sec,
        outcome = excluded.outcome,
        revision = urge_sessions.revision + 1,
        updated_at = excluded.updated_at`,
      [
        session.id,
        session.habitId,
        session.toolUsed,
        session.durationSec,
        session.outcome,
        session.createdAt,
        session.revision,
        session.updatedAt,
      ]
    );
    const saved = await this.db.getFirst<UrgeSessionRow>(
      'SELECT * FROM urge_sessions WHERE id = ?',
      [session.id]
    );
    if (!saved) {
      throw new Error(`Failed to reload urge_session "${session.id}".`);
    }
    return mapUrgeSessionRow(saved);
  }

  async listUrgeSessions(habitId?: string): Promise<UrgeSession[]> {
    const rows = habitId
      ? await this.db.getAll<UrgeSessionRow>(
          'SELECT * FROM urge_sessions WHERE habit_id = ? ORDER BY created_at DESC',
          [habitId]
        )
      : await this.db.getAll<UrgeSessionRow>(
          'SELECT * FROM urge_sessions ORDER BY created_at DESC'
        );
    return rows.map(mapUrgeSessionRow);
  }

  async getSyncMeta(key: string): Promise<string | null> {
    const row = await this.db.getFirst<SyncMetaRow>(
      'SELECT key, value FROM sync_meta WHERE key = ?',
      [key]
    );
    return row ? row.value : null;
  }

  async setSyncMeta(key: string, value: string): Promise<void> {
    await this.db.run(
      `INSERT INTO sync_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
  }
}

export interface ExpoSQLiteLikeDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(
    source: string,
    ...params: SqlBindValue[]
  ): Promise<{ changes: number }>;
  getFirstAsync<T>(
    source: string,
    ...params: SqlBindValue[]
  ): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: SqlBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

/**
 * Wraps an expo-sqlite SQLiteDatabase without importing expo-sqlite at module top-level.
 */
export function createExpoSqliteExecutor(
  db: ExpoSQLiteLikeDatabase
): SqlExecutor {
  return {
    exec: (sql) => db.execAsync(sql),
    run: (sql, params = []) => db.runAsync(sql, ...params),
    getFirst: (sql, params = []) => db.getFirstAsync(sql, ...params),
    getAll: (sql, params = []) => db.getAllAsync(sql, ...params),
    transaction: async <T>(fn: () => Promise<T>): Promise<T> => {
      let result!: T;
      await db.withTransactionAsync(async () => {
        result = await fn();
      });
      return result;
    },
  };
}

interface InMemoryStoreSnapshot {
  userVersion: number;
  habits: Map<string, HabitRow>;
  dailyLogs: Map<string, DailyLogRow>;
  affirmations: Map<string, AffirmationRow>;
  companionState: Map<string, CompanionStateRow>;
  urgeSessions: Map<string, UrgeSessionRow>;
  syncMeta: Map<string, SyncMetaRow>;
}

/**
 * Pure TypeScript in-memory SqlExecutor for fast, zero-native Node/unit testing.
 */
export class InMemorySqlExecutor implements SqlExecutor {
  private userVersion = 0;
  private habits = new Map<string, HabitRow>();
  private dailyLogs = new Map<string, DailyLogRow>();
  private affirmations = new Map<string, AffirmationRow>();
  private companionState = new Map<string, CompanionStateRow>();
  private urgeSessions = new Map<string, UrgeSessionRow>();
  private syncMeta = new Map<string, SyncMetaRow>();

  public pragmasExecuted: string[] = [];

  private cloneSnapshot(): InMemoryStoreSnapshot {
    return {
      userVersion: this.userVersion,
      habits: new Map(
        Array.from(this.habits.entries()).map(([k, v]) => [k, { ...v }])
      ),
      dailyLogs: new Map(
        Array.from(this.dailyLogs.entries()).map(([k, v]) => [k, { ...v }])
      ),
      affirmations: new Map(
        Array.from(this.affirmations.entries()).map(([k, v]) => [k, { ...v }])
      ),
      companionState: new Map(
        Array.from(this.companionState.entries()).map(([k, v]) => [k, { ...v }])
      ),
      urgeSessions: new Map(
        Array.from(this.urgeSessions.entries()).map(([k, v]) => [k, { ...v }])
      ),
      syncMeta: new Map(
        Array.from(this.syncMeta.entries()).map(([k, v]) => [k, { ...v }])
      ),
    };
  }

  private restoreSnapshot(snap: InMemoryStoreSnapshot): void {
    this.userVersion = snap.userVersion;
    this.habits = snap.habits;
    this.dailyLogs = snap.dailyLogs;
    this.affirmations = snap.affirmations;
    this.companionState = snap.companionState;
    this.urgeSessions = snap.urgeSessions;
    this.syncMeta = snap.syncMeta;
  }

  async exec(sql: string): Promise<void> {
    const normalized = sql.trim();
    const versionAssign = /^PRAGMA\s+user_version\s*=\s*(\d+)\s*;?$/i.exec(
      normalized
    );
    if (versionAssign) {
      this.userVersion = Number(versionAssign[1]);
      this.pragmasExecuted.push(normalized);
      return;
    }
    if (/^PRAGMA\s+/i.test(normalized)) {
      this.pragmasExecuted.push(normalized);
      return;
    }
    if (/^CREATE\s+(TABLE|INDEX)\s+IF\s+NOT\s+EXISTS/i.test(normalized)) {
      return;
    }
    throw new Error(`InMemorySqlExecutor.exec unsupported SQL: ${normalized}`);
  }

  async run(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<{ changes: number }> {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('INSERT OR IGNORE INTO habits')) {
      const id = String(params[0]);
      if (this.habits.has(id)) {
        return { changes: 0 };
      }
      this.habits.set(id, {
        id,
        title: String(params[1]),
        category: String(params[2]),
        color_hex: String(params[3]),
        icon_key: String(params[4]),
        target_days: Number(params[5]),
        is_archived: Number(params[6]),
        revision: Number(params[7]),
        updated_at: Number(params[8]),
        deleted_at: params[9] === null ? null : Number(params[9]),
      });
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO habits')) {
      const id = String(params[0]);
      const existing = this.habits.get(id);
      this.habits.set(id, {
        id,
        title: String(params[1]),
        category: String(params[2]),
        color_hex: String(params[3]),
        icon_key: String(params[4]),
        target_days: Number(params[5]),
        is_archived: Number(params[6]),
        revision: existing ? existing.revision + 1 : Number(params[7]),
        updated_at: Number(params[8]),
        deleted_at: params[9] === null ? null : Number(params[9]),
      });
      return { changes: 1 };
    }

    if (q.startsWith('UPDATE habits SET deleted_at = ?')) {
      const deletedAt = params[0] === null ? null : Number(params[0]);
      const updatedAt = Number(params[1]);
      const id = String(params[2]);
      const existing = this.habits.get(id);
      if (!existing) return { changes: 0 };
      existing.deleted_at = deletedAt;
      existing.revision += 1;
      existing.updated_at = updatedAt;
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO daily_logs')) {
      const id = String(params[0]);
      const habitId = String(params[1]);
      const logDate = String(params[2]);
      const status = String(params[3]);
      if (status !== 'tick' && status !== 'cross') {
        throw new Error(`CHECK constraint failed: invalid status "${status}"`);
      }
      const key = `${habitId}::${logDate}`;
      const existing = this.dailyLogs.get(key);
      this.dailyLogs.set(key, {
        id: existing ? existing.id : id,
        habit_id: habitId,
        log_date: logDate,
        status,
        urge_intensity: Number(params[4]),
        trigger_tag: params[5] === null ? null : String(params[5]),
        note: params[6] === null ? null : String(params[6]),
        revision: existing ? existing.revision + 1 : 1,
        updated_at: Number(params[7]),
        deleted_at: null,
      });
      return { changes: 1 };
    }

    if (q.startsWith('UPDATE daily_logs SET deleted_at = ?')) {
      const deletedAt = params[0] === null ? null : Number(params[0]);
      const updatedAt = Number(params[1]);
      const habitId = String(params[2]);
      const logDate = String(params[3]);
      const existing = this.dailyLogs.get(`${habitId}::${logDate}`);
      if (!existing) return { changes: 0 };
      existing.deleted_at = deletedAt;
      existing.revision += 1;
      existing.updated_at = updatedAt;
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO affirmations')) {
      const id = String(params[0]);
      const existing = this.affirmations.get(id);
      this.affirmations.set(id, {
        id,
        habit_id: params[1] === null ? null : String(params[1]),
        text_content: String(params[2]),
        audio_file_name: params[3] === null ? null : String(params[3]),
        audio_duration_ms: Number(params[4]),
        is_pinned_for_sos: Number(params[5]),
        play_count: Number(params[6]),
        revision: existing ? existing.revision + 1 : Number(params[7]),
        updated_at: Number(params[8]),
        deleted_at: params[9] === null ? null : Number(params[9]),
      });
      return { changes: 1 };
    }

    if (q.startsWith('UPDATE affirmations SET deleted_at = ?')) {
      const deletedAt = params[0] === null ? null : Number(params[0]);
      const updatedAt = Number(params[1]);
      const id = String(params[2]);
      const existing = this.affirmations.get(id);
      if (!existing) return { changes: 0 };
      existing.deleted_at = deletedAt;
      existing.revision += 1;
      existing.updated_at = updatedAt;
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO companion_state')) {
      const id = String(params[0]);
      const existing = this.companionState.get(id);
      this.companionState.set(id, {
        id,
        pet_name: String(params[1]),
        species: String(params[2]),
        xp: Number(params[3]),
        mood_state: String(params[4]),
        unlocked_brushes_json: String(params[5]),
        canvas_seed: Number(params[6]),
        revision: existing ? existing.revision + 1 : Number(params[7]),
        updated_at: Number(params[8]),
      });
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO urge_sessions')) {
      const id = String(params[0]);
      const outcome = String(params[4]);
      if (
        outcome !== 'surfed' &&
        outcome !== 'relapsed' &&
        outcome !== 'paused'
      ) {
        throw new Error(`CHECK constraint failed: invalid outcome "${outcome}"`);
      }
      const existing = this.urgeSessions.get(id);
      this.urgeSessions.set(id, {
        id,
        habit_id: params[1] === null ? null : String(params[1]),
        tool_used: String(params[2]),
        duration_sec: Number(params[3]),
        outcome,
        created_at: existing ? existing.created_at : Number(params[5]),
        revision: existing ? existing.revision + 1 : Number(params[6]),
        updated_at: Number(params[7]),
      });
      return { changes: 1 };
    }

    if (q.startsWith('INSERT INTO sync_meta')) {
      const key = String(params[0]);
      const value = String(params[1]);
      this.syncMeta.set(key, { key, value });
      return { changes: 1 };
    }

    throw new Error(`InMemorySqlExecutor.run unsupported SQL: ${q}`);
  }

  async getFirst<T>(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<T | null> {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (/^PRAGMA\s+user_version\s*;?$/i.test(q)) {
      return { user_version: this.userVersion } as T;
    }
    const rows = await this.getAll<T>(q, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async getAll<T>(
    sql: string,
    params: readonly SqlBindValue[] = []
  ): Promise<T[]> {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT * FROM habits')) {
      let items = Array.from(this.habits.values());
      if (q.includes('WHERE id = ?')) {
        const id = String(params[0]);
        items = items.filter((h) => h.id === id);
      }
      if (q.includes('deleted_at IS NULL')) {
        items = items.filter((h) => h.deleted_at === null);
      }
      if (q.includes('is_archived = 0')) {
        items = items.filter((h) => h.is_archived === 0);
      }
      items.sort((a, b) => a.updated_at - b.updated_at || a.id.localeCompare(b.id));
      return items.map((item) => ({ ...item })) as T[];
    }

    if (q.startsWith('SELECT * FROM daily_logs')) {
      let items = Array.from(this.dailyLogs.values());
      let paramIdx = 0;

      if (q.includes('WHERE habit_id = ? AND log_date = ?')) {
        const habitId = String(params[paramIdx++]);
        const logDate = String(params[paramIdx++]);
        items = items.filter(
          (l) => l.habit_id === habitId && l.log_date === logDate
        );
      } else if (q.includes('log_date >= ? AND log_date <= ?')) {
        const startDate = String(params[paramIdx++]);
        const endDate = String(params[paramIdx++]);
        items = items.filter(
          (l) => l.log_date >= startDate && l.log_date <= endDate
        );
        if (q.includes('AND habit_id = ?')) {
          const habitId = String(params[paramIdx++]);
          items = items.filter((l) => l.habit_id === habitId);
        }
      }

      if (q.includes('deleted_at IS NULL')) {
        items = items.filter((l) => l.deleted_at === null);
      }

      items.sort(
        (a, b) =>
          a.log_date.localeCompare(b.log_date) ||
          a.habit_id.localeCompare(b.habit_id)
      );
      return items.map((item) => ({ ...item })) as T[];
    }

    if (q.startsWith('SELECT * FROM affirmations')) {
      let items = Array.from(this.affirmations.values());
      let paramIdx = 0;
      if (q.includes('WHERE id = ?')) {
        const id = String(params[paramIdx++]);
        items = items.filter((a) => a.id === id);
      }
      if (q.includes('deleted_at IS NULL')) {
        items = items.filter((a) => a.deleted_at === null);
      }
      if (q.includes('is_pinned_for_sos = 1')) {
        items = items.filter((a) => a.is_pinned_for_sos === 1);
      }
      if (q.includes('habit_id = ?')) {
        const habitId = String(params[paramIdx++]);
        items = items.filter((a) => a.habit_id === habitId);
      }
      items.sort(
        (a, b) =>
          b.is_pinned_for_sos - a.is_pinned_for_sos ||
          b.updated_at - a.updated_at
      );
      return items.map((item) => ({ ...item })) as T[];
    }

    if (q.startsWith('SELECT * FROM companion_state')) {
      let items = Array.from(this.companionState.values());
      if (q.includes('WHERE id = ?')) {
        const id = String(params[0]);
        items = items.filter((c) => c.id === id);
      }
      return items.map((item) => ({ ...item })) as T[];
    }

    if (q.startsWith('SELECT * FROM urge_sessions')) {
      let items = Array.from(this.urgeSessions.values());
      if (q.includes('WHERE habit_id = ?')) {
        const habitId = String(params[0]);
        items = items.filter((s) => s.habit_id === habitId);
      }
      items.sort((a, b) => b.created_at - a.created_at);
      return items.map((item) => ({ ...item })) as T[];
    }

    if (q.startsWith('SELECT key, value FROM sync_meta WHERE key = ?')) {
      const key = String(params[0]);
      const found = this.syncMeta.get(key);
      return found ? ([{ ...found }] as T[]) : [];
    }

    throw new Error(`InMemorySqlExecutor.getAll unsupported SQL: ${q}`);
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const snap = this.cloneSnapshot();
    try {
      return await fn();
    } catch (err) {
      this.restoreSnapshot(snap);
      throw err;
    }
  }
}
