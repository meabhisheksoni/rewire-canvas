import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  Affirmation,
  CompanionState,
  DailyLog,
  Habit,
} from '../../core/types.ts';
import {
  VaultDecryptionError,
  VaultIntegrityError,
  base64ToBytes,
  bytesToBase64,
  computeSha256Hex,
  decryptJsonPayload,
  encryptJsonPayload,
  generateVaultKeyBytes,
} from '../cryptoVault.ts';
import {
  DRIVE_APPDATA_SCOPE,
  GoogleDriveAppDataClient,
  SNAPSHOT_FILE_NAME,
  type FetchLike,
  syncSnapshotWithGoogleDrive,
} from '../googleDriveAppData.ts';
import {
  type SyncSnapshot,
  type SyncableUrgeSession,
  mergeCompanionState,
  mergeSnapshots,
} from '../mergeEngine.ts';

function makeHabit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    title: `Habit ${id}`,
    category: 'porn',
    colorHex: '#3D5275',
    iconKey: 'shield',
    targetDays: 90,
    isArchived: false,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
    ...overrides,
  };
}

function makeLog(
  habitId: string,
  logDate: string,
  overrides: Partial<DailyLog> = {}
): DailyLog {
  return {
    id: `${habitId}_${logDate}`,
    habitId,
    logDate,
    status: 'tick',
    urgeIntensity: 0,
    triggerTag: null,
    note: null,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
    ...overrides,
  };
}

function makeAffirmation(
  id: string,
  overrides: Partial<Affirmation> = {}
): Affirmation {
  return {
    id,
    habitId: 'h1',
    textContent: 'I deserve calm clarity.',
    audioFileName: null,
    audioDurationMs: 0,
    isPinnedForSos: true,
    playCount: 0,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
    ...overrides,
  };
}

function makeCompanion(
  overrides: Partial<CompanionState> = {}
): CompanionState {
  return {
    id: 'primary',
    petName: 'Pip',
    species: 'fox_brush',
    xp: 50,
    moodState: 'calm',
    unlockedBrushes: ['charcoal', 'sage_ink'],
    canvasSeed: 42,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  };
}

function makeSession(
  id: string,
  overrides: Partial<SyncableUrgeSession> = {}
): SyncableUrgeSession {
  return {
    id,
    habitId: 'h1',
    toolUsed: 'breath_canvas',
    durationSec: 60,
    outcome: 'surfed',
    createdAt: 1_700_000_000_000,
    revision: 1,
    updatedAt: 1_700_000_000_000,
    deletedAt: null,
    ...overrides,
  };
}

function createMockDriveServer() {
  const files = new Map<
    string,
    { id: string; name: string; content: string; modifiedTime: string }
  >();
  let seq = 0;
  const requests: Array<{
    method: string;
    url: string;
    authHeader?: string;
    body?: string;
  }> = [];

  const fetchFn: FetchLike = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    requests.push({
      method,
      url,
      authHeader: init.headers?.Authorization,
      body: init.body,
    });

    if (!init.headers?.Authorization?.startsWith('Bearer ')) {
      return {
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        text: async () => 'Missing Bearer token',
        json: async () => ({ error: 'Unauthorized' }),
      };
    }

    // List files in appDataFolder
    if (
      method === 'GET' &&
      url.startsWith('https://www.googleapis.com/drive/v3/files?')
    ) {
      const parsedUrl = new URL(url);
      assert.equal(parsedUrl.searchParams.get('spaces'), 'appDataFolder');
      const q = parsedUrl.searchParams.get('q') ?? '';
      const nameMatch = /name = '([^']+)'/.exec(q);
      const targetName = nameMatch?.[1];
      const matched = Array.from(files.values())
        .filter((f) => (!targetName ? true : f.name === targetName))
        .map((f) => ({
          id: f.id,
          name: f.name,
          modifiedTime: f.modifiedTime,
          size: String(f.content.length),
        }));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ files: matched }),
        json: async () => ({ files: matched }),
      };
    }

    // Download file media
    const downloadMatch =
      /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media$/.exec(
        url
      );
    if (method === 'GET' && downloadMatch) {
      const id = decodeURIComponent(downloadMatch[1]);
      const entry = files.get(id);
      if (!entry) {
        return {
          ok: false,
          status: 404,
          statusText: 'Not Found',
          text: async () => 'Not found',
          json: async () => ({ error: 'Not found' }),
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => entry.content,
        json: async () => JSON.parse(entry.content),
      };
    }

    // Multipart upload (POST create or PATCH update)
    if (
      (method === 'POST' || method === 'PATCH') &&
      url.startsWith('https://www.googleapis.com/upload/drive/v3/files')
    ) {
      const contentType = init.headers?.['Content-Type'] ?? '';
      const boundaryMatch = /boundary=([^\s;]+)/.exec(contentType);
      assert.ok(boundaryMatch, 'Multipart upload must specify boundary');
      const boundary = boundaryMatch[1];
      const rawBody = init.body ?? '';
      const parts = rawBody.split(`--${boundary}`);
      assert.ok(parts.length >= 3, 'Multipart body must have metadata and payload');

      const metaPart = parts[1];
      const payloadPart = parts[2];
      const metaJsonStr = metaPart.split(/\r\n\r\n/)[1]?.trim() ?? '{}';
      const payloadStr = payloadPart.split(/\r\n\r\n/)[1]?.trim() ?? '';
      const metadata = JSON.parse(metaJsonStr) as {
        name?: string;
        parents?: string[];
      };

      if (method === 'POST') {
        assert.deepEqual(metadata.parents, ['appDataFolder']);
        seq += 1;
        const id = `drive_file_${seq}`;
        const record = {
          id,
          name: metadata.name ?? SNAPSHOT_FILE_NAME,
          content: payloadStr,
          modifiedTime: new Date(1_700_000_000_000 + seq * 1000).toISOString(),
        };
        files.set(id, record);
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify(record),
          json: async () => ({
            id: record.id,
            name: record.name,
            modifiedTime: record.modifiedTime,
            size: String(record.content.length),
          }),
        };
      }

      // PATCH update must NOT include `parents`
      assert.equal(metadata.parents, undefined);
      const patchMatch =
        /\/upload\/drive\/v3\/files\/([^?]+)\?/.exec(url);
      assert.ok(patchMatch, 'PATCH URL must target fileId');
      const id = decodeURIComponent(patchMatch[1]);
      const existing = files.get(id);
      if (!existing) {
        return {
          ok: false,
          status: 404,
          statusText: 'Not Found',
          text: async () => 'Not found',
          json: async () => ({}),
        };
      }
      existing.content = payloadStr;
      existing.modifiedTime = new Date(Date.now()).toISOString();
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(existing),
        json: async () => ({
          id: existing.id,
          name: existing.name,
          modifiedTime: existing.modifiedTime,
          size: String(existing.content.length),
        }),
      };
    }

    // Delete file
    const deleteMatch =
      /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)$/.exec(url);
    if (method === 'DELETE' && deleteMatch) {
      const id = decodeURIComponent(deleteMatch[1]);
      const existed = files.delete(id);
      return {
        ok: existed,
        status: existed ? 204 : 404,
        text: async () => '',
        json: async () => ({}),
      };
    }

    throw new Error(`Unexpected mock Drive request: ${method} ${url}`);
  };

  return { fetchFn, files, requests };
}

test('AES-256-GCM cryptoVault round-trips payloads with device key and PBKDF2 passphrase', async () => {
  const sample: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: 1_700_000_000_000,
    deviceId: 'dev_a',
    habits: [makeHabit('h1', { title: 'Private Journal Track' })],
    dailyLogs: [makeLog('h1', '2026-12-01')],
    affirmations: [makeAffirmation('a1')],
    companionState: makeCompanion(),
    urgeSessions: [makeSession('u1')],
  };

  const deviceKey = generateVaultKeyBytes();
  const deviceEnvelope = await encryptJsonPayload(sample, deviceKey);
  assert.equal(deviceEnvelope.version, 1);
  assert.equal(deviceEnvelope.kdf, 'raw');
  assert.ok(!deviceEnvelope.ciphertextB64.includes('Private Journal Track'));

  const decodedDevice = await decryptJsonPayload<SyncSnapshot>(
    deviceEnvelope,
    deviceKey
  );
  assert.deepEqual(decodedDevice, sample);

  // Zero-knowledge PBKDF2-SHA256 passphrase mode
  const passEnvelope = await encryptJsonPayload(sample, {
    mode: 'passphrase',
    passphrase: 'correct horse watercolor fox',
    iterations: 10_000,
  });
  assert.equal(passEnvelope.kdf, 'pbkdf2-sha256');
  assert.ok(passEnvelope.saltB64);

  const decodedPass = await decryptJsonPayload<SyncSnapshot>(passEnvelope, {
    mode: 'passphrase',
    passphrase: 'correct horse watercolor fox',
  });
  assert.deepEqual(decodedPass, sample);
});

test('AES-256-GCM cryptoVault rejects ciphertext tampering, sha256 mismatch, IV flips, and wrong keys', async () => {
  const key = generateVaultKeyBytes();
  const envelope = await encryptJsonPayload({ secret: 'calm studio' }, key);

  // 1. Wrong device key -> VaultDecryptionError
  const wrongKey = generateVaultKeyBytes();
  await assert.rejects(
    () => decryptJsonPayload(envelope, wrongKey),
    VaultDecryptionError
  );

  // 2. Ciphertext bit flip without updating sha256 -> VaultIntegrityError
  const ctBytes = base64ToBytes(envelope.ciphertextB64);
  ctBytes[0] ^= 0xff;
  const tamperedShaEnvelope = {
    ...envelope,
    ciphertextB64: bytesToBase64(ctBytes),
  };
  await assert.rejects(
    () => decryptJsonPayload(tamperedShaEnvelope, key),
    VaultIntegrityError
  );

  // 3. Ciphertext bit flip WITH recomputed sha256 -> GCM auth tag rejection (VaultDecryptionError)
  const recomputedSha = await computeSha256Hex(ctBytes);
  const tamperedTagEnvelope = {
    ...tamperedShaEnvelope,
    sha256: recomputedSha,
  };
  await assert.rejects(
    () => decryptJsonPayload(tamperedTagEnvelope, key),
    VaultDecryptionError
  );

  // 4. IV bit flip -> VaultDecryptionError
  const ivBytes = base64ToBytes(envelope.ivB64);
  ivBytes[0] ^= 0x01;
  await assert.rejects(
    () =>
      decryptJsonPayload({ ...envelope, ivB64: bytesToBase64(ivBytes) }, key),
    VaultDecryptionError
  );

  // 5. Wrong passphrase -> VaultDecryptionError
  const passEnvelope = await encryptJsonPayload(
    { secret: 'late night urge note' },
    { mode: 'passphrase', passphrase: 'my-strong-passphrase', iterations: 10_000 }
  );
  await assert.rejects(
    () =>
      decryptJsonPayload(passEnvelope, {
        mode: 'passphrase',
        passphrase: 'wrong-passphrase',
      }),
    VaultDecryptionError
  );
});

test('mergeEngine performs deterministic LWW by updatedAt with revision tie-break and preserves tombstones + CompanionState.xp', () => {
  const local: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: 2000,
    deviceId: 'device_a',
    habits: [
      // Local has newer updatedAt
      makeHabit('h1', { title: 'Updated Local', updatedAt: 5000, revision: 2 }),
      // Same updatedAt, lower revision than incoming
      makeHabit('h2', { title: 'Stale Rev', updatedAt: 4000, revision: 1 }),
      // Exact tie on updatedAt + revision, active vs incoming tombstone -> tombstone wins
      makeHabit('h3', {
        title: 'Deleted Elsewhere',
        updatedAt: 3000,
        revision: 2,
        deletedAt: null,
      }),
    ],
    dailyLogs: [
      makeLog('h1', '2026-12-01', {
        status: 'tick',
        updatedAt: 2000,
        revision: 1,
      }),
      makeLog('h1', '2026-12-02', {
        status: 'tick',
        updatedAt: 4500,
        revision: 2,
        deletedAt: 4500,
      }),
    ],
    affirmations: [
      makeAffirmation('a1', {
        textContent: 'Local text',
        playCount: 3,
        updatedAt: 2000,
        revision: 1,
      }),
    ],
    companionState: makeCompanion({
      petName: 'Pip',
      xp: 120,
      unlockedBrushes: ['charcoal', 'gold_leaf'],
      updatedAt: 3000,
      revision: 2,
    }),
    urgeSessions: [
      makeSession('u1', {
        durationSec: 60,
        updatedAt: 2000,
        revision: 1,
        deletedAt: null,
      }),
    ],
  };

  const incoming: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: 6000,
    deviceId: 'device_b',
    habits: [
      makeHabit('h1', { title: 'Older Remote', updatedAt: 4000, revision: 5 }),
      makeHabit('h2', {
        title: 'Higher Revision Wins Tie',
        updatedAt: 4000,
        revision: 3,
      }),
      makeHabit('h3', {
        title: 'Deleted Elsewhere',
        updatedAt: 3000,
        revision: 2,
        deletedAt: 3000,
      }),
    ],
    dailyLogs: [
      makeLog('h1', '2026-12-01', {
        status: 'cross',
        triggerTag: 'late_night',
        updatedAt: 5000,
        revision: 2,
      }),
      // Older active log should NOT resurrect local tombstone
      makeLog('h1', '2026-12-02', {
        status: 'tick',
        updatedAt: 3000,
        revision: 1,
        deletedAt: null,
      }),
    ],
    affirmations: [
      makeAffirmation('a1', {
        textContent: 'Refined remote affirmation',
        playCount: 7,
        updatedAt: 5500,
        revision: 2,
      }),
    ],
    companionState: makeCompanion({
      petName: 'Pippin',
      xp: 135,
      unlockedBrushes: ['charcoal', 'sage_ink', 'starlight'],
      updatedAt: 5000,
      revision: 3,
    }),
    urgeSessions: [
      makeSession('u1', {
        durationSec: 60,
        updatedAt: 4000,
        revision: 2,
        deletedAt: 4000,
      }),
    ],
  };

  // With baselineCompanionXp = 100: local earned +20, incoming earned +35 -> merged = 155
  const resultAB = mergeSnapshots(local, incoming, { baselineCompanionXp: 100 });
  const resultBA = mergeSnapshots(incoming, local, { baselineCompanionXp: 100 });

  assert.equal(resultAB.merged.habits.find((h) => h.id === 'h1')?.title, 'Updated Local');
  assert.equal(
    resultAB.merged.habits.find((h) => h.id === 'h2')?.title,
    'Higher Revision Wins Tie'
  );
  assert.equal(resultAB.merged.habits.find((h) => h.id === 'h3')?.deletedAt, 3000);

  const log1 = resultAB.merged.dailyLogs.find((l) => l.logDate === '2026-12-01');
  assert.equal(log1?.status, 'cross');
  assert.equal(log1?.triggerTag, 'late_night');

  const log2 = resultAB.merged.dailyLogs.find((l) => l.logDate === '2026-12-02');
  assert.equal(log2?.deletedAt, 4500);

  const aff1 = resultAB.merged.affirmations.find((a) => a.id === 'a1');
  assert.equal(aff1?.textContent, 'Refined remote affirmation');
  assert.equal(aff1?.playCount, 7);

  const session1 = resultAB.merged.urgeSessions.find((s) => s.id === 'u1');
  assert.equal(session1?.deletedAt, 4000);

  assert.equal(resultAB.merged.companionState?.petName, 'Pippin');
  assert.equal(resultAB.merged.companionState?.xp, 155);
  assert.deepEqual(resultAB.merged.companionState?.unlockedBrushes, [
    'charcoal',
    'gold_leaf',
    'sage_ink',
    'starlight',
  ]);
  assert.equal(resultAB.stats.tombstonesPreserved, 3);

  // Commutativity on merged collections
  assert.deepEqual(resultAB.merged.habits, resultBA.merged.habits);
  assert.deepEqual(resultAB.merged.dailyLogs, resultBA.merged.dailyLogs);
  assert.deepEqual(resultAB.merged.affirmations, resultBA.merged.affirmations);
  assert.deepEqual(resultAB.merged.urgeSessions, resultBA.merged.urgeSessions);
  assert.deepEqual(
    resultAB.merged.companionState,
    resultBA.merged.companionState
  );

  // Without baseline: max-preserve guarantees XP never decreases
  const noBaseline = mergeCompanionState(
    makeCompanion({ xp: 210, updatedAt: 1000 }),
    makeCompanion({ xp: 150, updatedAt: 5000 })
  );
  assert.equal(noBaseline?.xp, 210);
});

test('GoogleDriveAppDataClient handles encrypted appDataFolder upload, PATCH update, download/merge, and delete', async () => {
  assert.equal(
    DRIVE_APPDATA_SCOPE,
    'https://www.googleapis.com/auth/drive.appdata'
  );

  const server = createMockDriveServer();
  const client = new GoogleDriveAppDataClient({
    getAccessToken: async () => 'ya29.mock-appdata-token',
    fetchFn: server.fetchFn,
  });

  const keyInput = {
    mode: 'passphrase' as const,
    passphrase: 'studio-recovery-phrase',
    iterations: 10_000,
  };

  // Device A uploads initial snapshot (creates via POST)
  const deviceASnapshot: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: 1000,
    deviceId: 'device_a',
    habits: [makeHabit('h1', { title: 'No Porn', updatedAt: 1000 })],
    dailyLogs: [makeLog('h1', '2026-12-01', { updatedAt: 1000 })],
    affirmations: [makeAffirmation('a1', { updatedAt: 1000 })],
    companionState: makeCompanion({ xp: 20, updatedAt: 1000 }),
    urgeSessions: [],
  };

  const firstSync = await syncSnapshotWithGoogleDrive({
    client,
    localSnapshot: deviceASnapshot,
    keyInput,
  });
  assert.equal(firstSync.uploadedFile.id, 'drive_file_1');
  assert.equal(firstSync.mergeStats, null);
  assert.equal(server.files.size, 1);

  // Ensure stored Drive file content is encrypted (no plaintext habit titles)
  const rawStored = server.files.get('drive_file_1')?.content ?? '';
  assert.ok(!rawStored.includes('No Porn'));
  assert.ok(!rawStored.includes('I deserve calm clarity'));

  // Device B syncs with concurrent logs & XP (downloads, decrypts, merges, PATCHes)
  const deviceBSnapshot: SyncSnapshot = {
    schemaVersion: 1,
    exportedAt: 2000,
    deviceId: 'device_b',
    habits: [makeHabit('h1', { title: 'No Porn', updatedAt: 1000 })],
    dailyLogs: [makeLog('h1', '2026-12-02', { updatedAt: 2000 })],
    affirmations: [],
    companionState: makeCompanion({ xp: 45, updatedAt: 2000, revision: 2 }),
    urgeSessions: [makeSession('u1', { updatedAt: 2000 })],
  };

  const secondSync = await syncSnapshotWithGoogleDrive({
    client,
    localSnapshot: deviceBSnapshot,
    keyInput,
  });
  assert.equal(secondSync.uploadedFile.id, 'drive_file_1');
  assert.equal(secondSync.snapshot.dailyLogs.length, 2);
  assert.equal(secondSync.snapshot.affirmations.length, 1);
  assert.equal(secondSync.snapshot.urgeSessions.length, 1);
  assert.equal(secondSync.snapshot.companionState?.xp, 45);
  assert.ok(server.requests.some((r) => r.method === 'PATCH'));

  // Wrong passphrase aborts restore cleanly without uploading or corrupting Drive
  await assert.rejects(
    () =>
      syncSnapshotWithGoogleDrive({
        client,
        localSnapshot: deviceBSnapshot,
        keyInput: { mode: 'passphrase', passphrase: 'wrong-phrase' },
      }),
    VaultDecryptionError
  );

  // Delete backup removes file from appDataFolder
  const deleted = await client.deleteBackup();
  assert.equal(deleted.deletedCount, 1);
  assert.equal(server.files.size, 0);
  const afterDelete = await client.downloadSnapshotEnvelope();
  assert.equal(afterDelete, null);
});
