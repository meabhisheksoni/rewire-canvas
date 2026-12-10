/**
 * Deterministic Multi-Device Conflict Merge Engine (M8)
 *
 * Pure TypeScript Last-Write-Wins (LWW) merger by `updatedAt` with tie-break on `revision`,
 * preserving `deletedAt` tombstones across Habit, DailyLog, Affirmation, CompanionState,
 * and UrgeSession, plus additive/max-preserve progress protection for `CompanionState.xp`.
 */

import type {
  Affirmation,
  CompanionState,
  DailyLog,
  Habit,
  UrgeSession,
} from '../core/types.ts';

export type SyncableUrgeSession = UrgeSession & {
  deletedAt?: number | null;
};

export type SyncableCompanionState = CompanionState & {
  deletedAt?: number | null;
};

export interface SyncSnapshot {
  schemaVersion: 1;
  exportedAt: number;
  deviceId: string;
  habits: Habit[];
  dailyLogs: DailyLog[];
  affirmations: Affirmation[];
  companionState: SyncableCompanionState | null;
  urgeSessions: SyncableUrgeSession[];
}

export interface MergeOptions {
  /**
   * Optional last-synced XP baseline so concurrent XP earned on two devices
   * can be combined additively: baselineXp + (localDelta) + (incomingDelta).
   * When omitted, falls back to Math.max(local.xp, incoming.xp).
   */
  baselineCompanionXp?: number;
}

export interface MergeStats {
  habitsTotal: number;
  dailyLogsTotal: number;
  affirmationsTotal: number;
  urgeSessionsTotal: number;
  tombstonesPreserved: number;
  conflictsResolved: number;
}

export interface MergeResult {
  merged: SyncSnapshot;
  stats: MergeStats;
}

interface LwwSyncRecord {
  id: string;
  updatedAt: number;
  revision: number;
  deletedAt?: number | null;
}

function stableRecordDigest(record: object): string {
  const entries = Object.entries(record as Record<string, unknown>).sort(
    ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)
  );
  return JSON.stringify(entries);
}

/**
 * Deterministic LWW comparator:
 * 1. Higher `updatedAt` wins.
 * 2. Tie-break on higher `revision`.
 * 3. If still tied, tombstone (`deletedAt !== null && deletedAt !== undefined`) wins
 *    so soft-deletions are never silently resurrected.
 * 4. Final tie-break via deterministic canonical digest so merge(A, B) === merge(B, A).
 *
 * Returns > 0 if `candidate` beats `current`, < 0 if `current` beats `candidate`, 0 if identical.
 */
export function compareLwwRecords<T extends LwwSyncRecord>(
  current: T,
  candidate: T
): number {
  if (candidate.updatedAt !== current.updatedAt) {
    return candidate.updatedAt - current.updatedAt;
  }
  if (candidate.revision !== current.revision) {
    return candidate.revision - current.revision;
  }

  const currentDeleted = current.deletedAt != null;
  const candidateDeleted = candidate.deletedAt != null;
  if (candidateDeleted !== currentDeleted) {
    return candidateDeleted ? 1 : -1;
  }

  const currentDigest = stableRecordDigest(current);
  const candidateDigest = stableRecordDigest(candidate);
  if (candidateDigest === currentDigest) {
    return 0;
  }
  return candidateDigest > currentDigest ? 1 : -1;
}

export function mergeLwwRecord<T extends LwwSyncRecord>(
  local: T,
  incoming: T
): { winner: T; hadConflict: boolean } {
  const cmp = compareLwwRecords(local, incoming);
  if (cmp === 0) {
    return { winner: { ...local }, hadConflict: false };
  }
  const winner = cmp > 0 ? { ...incoming } : { ...local };
  return { winner, hadConflict: true };
}

export function mergeDailyLogRecord(
  local: DailyLog,
  incoming: DailyLog
): { winner: DailyLog; hadConflict: boolean } {
  return mergeLwwRecord(local, incoming);
}

export function mergeAffirmationRecord(
  local: Affirmation,
  incoming: Affirmation
): { winner: Affirmation; hadConflict: boolean } {
  const { winner, hadConflict } = mergeLwwRecord(local, incoming);
  // Preserve cumulative playCount even when text/pin metadata changes concurrently.
  const maxPlayCount = Math.max(local.playCount, incoming.playCount);
  return {
    winner: {
      ...winner,
      playCount: winner.deletedAt !== null ? winner.playCount : maxPlayCount,
    },
    hadConflict,
  };
}

export function mergeUrgeSessionRecord(
  local: SyncableUrgeSession,
  incoming: SyncableUrgeSession
): { winner: SyncableUrgeSession; hadConflict: boolean } {
  const normalizedLocal: SyncableUrgeSession = {
    ...local,
    deletedAt: local.deletedAt ?? null,
  };
  const normalizedIncoming: SyncableUrgeSession = {
    ...incoming,
    deletedAt: incoming.deletedAt ?? null,
  };
  return mergeLwwRecord(normalizedLocal, normalizedIncoming);
}

/**
 * Merges CompanionState using LWW for mood/name/seed while guaranteeing XP
 * progress and unlocked brushes are never lost across concurrent devices.
 */
export function mergeCompanionState(
  local: SyncableCompanionState | null,
  incoming: SyncableCompanionState | null,
  options?: MergeOptions
): SyncableCompanionState | null {
  if (!local && !incoming) return null;
  if (!local) return incoming ? { ...incoming, unlockedBrushes: [...incoming.unlockedBrushes] } : null;
  if (!incoming) return { ...local, unlockedBrushes: [...local.unlockedBrushes] };

  const cmp = compareLwwRecords(local, incoming);
  const winner = cmp > 0 ? incoming : local;

  const unlockedSet = new Set<string>([
    ...local.unlockedBrushes,
    ...incoming.unlockedBrushes,
  ]);

  let mergedXp = Math.max(local.xp, incoming.xp);
  const baseline = options?.baselineCompanionXp;
  if (
    baseline !== undefined &&
    baseline >= 0 &&
    local.xp >= baseline &&
    incoming.xp >= baseline &&
    cmp !== 0
  ) {
    const localDelta = local.xp - baseline;
    const incomingDelta = incoming.xp - baseline;
    mergedXp = Math.max(mergedXp, baseline + localDelta + incomingDelta);
  }

  const deletedAt =
    winner.deletedAt !== undefined
      ? winner.deletedAt
      : local.deletedAt ?? incoming.deletedAt ?? null;

  const result: SyncableCompanionState = {
    ...winner,
    xp: mergedXp,
    unlockedBrushes: Array.from(unlockedSet).sort(),
    revision: Math.max(local.revision, incoming.revision),
    updatedAt: Math.max(local.updatedAt, incoming.updatedAt),
  };

  if (deletedAt !== null && deletedAt !== undefined) {
    result.deletedAt = deletedAt;
  } else if (
    local.deletedAt !== undefined ||
    incoming.deletedAt !== undefined
  ) {
    result.deletedAt = null;
  }

  return result;
}

function mergeCollectionByKey<T extends LwwSyncRecord>(
  localItems: readonly T[],
  incomingItems: readonly T[],
  getKey: (item: T) => string,
  mergePair: (local: T, incoming: T) => { winner: T; hadConflict: boolean }
): { items: T[]; conflicts: number } {
  const map = new Map<string, T>();
  let conflicts = 0;

  for (const item of localItems) {
    const key = getKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...item });
    } else {
      const { winner, hadConflict } = mergePair(existing, item);
      map.set(key, winner);
      if (hadConflict) conflicts += 1;
    }
  }

  for (const item of incomingItems) {
    const key = getKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...item });
    } else {
      const { winner, hadConflict } = mergePair(existing, item);
      map.set(key, winner);
      if (hadConflict) conflicts += 1;
    }
  }

  const sorted = Array.from(map.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, value]) => value);

  return { items: sorted, conflicts };
}

function countTombstones(snapshot: SyncSnapshot): number {
  let count = 0;
  for (const h of snapshot.habits) if (h.deletedAt != null) count += 1;
  for (const l of snapshot.dailyLogs) if (l.deletedAt != null) count += 1;
  for (const a of snapshot.affirmations) if (a.deletedAt != null) count += 1;
  for (const s of snapshot.urgeSessions) if (s.deletedAt != null) count += 1;
  if (snapshot.companionState?.deletedAt != null) count += 1;
  return count;
}

export function mergeSnapshots(
  local: SyncSnapshot,
  incoming: SyncSnapshot,
  options?: MergeOptions
): MergeResult {
  const habits = mergeCollectionByKey(
    local.habits,
    incoming.habits,
    (h) => h.id,
    mergeLwwRecord
  );

  // DailyLog logical key is (habitId, logDate) — matching repository UNIQUE(habit_id, log_date)
  const dailyLogs = mergeCollectionByKey(
    local.dailyLogs,
    incoming.dailyLogs,
    (l) => `${l.habitId}::${l.logDate}`,
    mergeDailyLogRecord
  );

  const affirmations = mergeCollectionByKey(
    local.affirmations,
    incoming.affirmations,
    (a) => a.id,
    mergeAffirmationRecord
  );

  const urgeSessions = mergeCollectionByKey(
    local.urgeSessions,
    incoming.urgeSessions,
    (s) => s.id,
    mergeUrgeSessionRecord
  );

  const companionState = mergeCompanionState(
    local.companionState,
    incoming.companionState,
    options
  );

  const companionConflict =
    local.companionState &&
    incoming.companionState &&
    compareLwwRecords(local.companionState, incoming.companionState) !== 0
      ? 1
      : 0;

  const merged: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: Math.max(local.exportedAt, incoming.exportedAt),
    deviceId: local.deviceId,
    habits: habits.items,
    dailyLogs: dailyLogs.items,
    affirmations: affirmations.items,
    companionState,
    urgeSessions: urgeSessions.items,
  };

  return {
    merged,
    stats: {
      habitsTotal: merged.habits.length,
      dailyLogsTotal: merged.dailyLogs.length,
      affirmationsTotal: merged.affirmations.length,
      urgeSessionsTotal: merged.urgeSessions.length,
      tombstonesPreserved: countTombstones(merged),
      conflictsResolved:
        habits.conflicts +
        dailyLogs.conflicts +
        affirmations.conflicts +
        urgeSessions.conflicts +
        companionConflict,
    },
  };
}
