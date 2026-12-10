/**
 * Local-First SQLite Schema & Migration Runner
 * Derived from docs/research/03-react-native-architecture.md (Section 3.2).
 * Supports expo-sqlite (with WAL + SQLCipher) and injectable test executors.
 */

export type SqlBindValue = string | number | null;

export interface SqlExecutor {
  exec(sql: string): Promise<void>;
  run(
    sql: string,
    params?: readonly SqlBindValue[]
  ): Promise<{ changes: number }>;
  getFirst<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T | null>;
  getAll<T>(sql: string, params?: readonly SqlBindValue[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}

export const SCHEMA_VERSION = 1;

export const TABLE_DDL = {
  habits: `
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#2E7D4F',
  icon_key TEXT NOT NULL DEFAULT 'leaf',
  target_days INTEGER NOT NULL DEFAULT 90,
  is_archived INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);`.trim(),

  daily_logs: `
CREATE TABLE IF NOT EXISTS daily_logs (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT NOT NULL REFERENCES habits(id),
  log_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('tick', 'cross')),
  urge_intensity INTEGER NOT NULL DEFAULT 0,
  trigger_tag TEXT,
  note TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE(habit_id, log_date)
);`.trim(),

  daily_logs_indexes: `
CREATE INDEX IF NOT EXISTS idx_daily_logs_month ON daily_logs(habit_id, log_date);
CREATE INDEX IF NOT EXISTS idx_daily_logs_date ON daily_logs(log_date);`.trim(),

  affirmations: `
CREATE TABLE IF NOT EXISTS affirmations (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),
  text_content TEXT NOT NULL,
  audio_file_name TEXT,
  audio_duration_ms INTEGER NOT NULL DEFAULT 0,
  is_pinned_for_sos INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);`.trim(),

  affirmations_indexes: `
CREATE INDEX IF NOT EXISTS idx_affirmations_pinned ON affirmations(is_pinned_for_sos, deleted_at);`.trim(),

  companion_state: `
CREATE TABLE IF NOT EXISTS companion_state (
  id TEXT PRIMARY KEY NOT NULL DEFAULT 'primary',
  pet_name TEXT NOT NULL DEFAULT 'Pip',
  species TEXT NOT NULL DEFAULT 'fox_brush',
  xp INTEGER NOT NULL DEFAULT 0,
  mood_state TEXT NOT NULL DEFAULT 'calm',
  unlocked_brushes_json TEXT NOT NULL DEFAULT '["charcoal","sage_ink"]',
  canvas_seed INTEGER NOT NULL DEFAULT 42,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);`.trim(),

  urge_sessions: `
CREATE TABLE IF NOT EXISTS urge_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  habit_id TEXT REFERENCES habits(id),
  tool_used TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('surfed', 'relapsed', 'paused')),
  created_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);`.trim(),

  sync_meta: `
CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);`.trim(),
} as const;

export interface SchemaMigration {
  version: number;
  statements: readonly string[];
}

export const MIGRATIONS: readonly SchemaMigration[] = [
  {
    version: 1,
    statements: [
      TABLE_DDL.habits,
      TABLE_DDL.daily_logs,
      TABLE_DDL.daily_logs_indexes,
      TABLE_DDL.affirmations,
      TABLE_DDL.affirmations_indexes,
      TABLE_DDL.companion_state,
      TABLE_DDL.urge_sessions,
      TABLE_DDL.sync_meta,
    ],
  },
];

/**
 * Configures SQLCipher key (when provided) and enables WAL mode + foreign keys.
 * Must be called immediately after opening the SQLite database before running queries.
 */
export async function initializeDatabasePragmas(
  executor: SqlExecutor,
  options?: { encryptionKey?: string; enableWal?: boolean }
): Promise<void> {
  if (options?.encryptionKey) {
    const escapedKey = options.encryptionKey.replace(/'/g, "''");
    await executor.exec(`PRAGMA key = '${escapedKey}';`);
  }
  if (options?.enableWal !== false) {
    await executor.exec(`PRAGMA journal_mode = 'wal';`);
  }
  await executor.exec('PRAGMA foreign_keys = ON;');
}

/**
 * Runs pending schema migrations inside a transaction using SQLite PRAGMA user_version.
 */
export async function runMigrations(executor: SqlExecutor): Promise<number> {
  const versionRow = await executor.getFirst<{ user_version: number }>(
    'PRAGMA user_version;'
  );
  let currentVersion = versionRow?.user_version ?? 0;

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) {
      continue;
    }
    await executor.transaction(async () => {
      for (const statement of migration.statements) {
        await executor.exec(statement);
      }
      await executor.exec(`PRAGMA user_version = ${migration.version};`);
    });
    currentVersion = migration.version;
  }

  return currentVersion;
}
