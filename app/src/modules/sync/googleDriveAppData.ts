/**
 * Zero-Server Google Drive REST API v3 `appDataFolder` Client (M8)
 *
 * Uses strictly the `https://www.googleapis.com/auth/drive.appdata` scope so
 * Rewire Canvas can only access its own hidden app-specific folder and cannot
 * list or read any of the user's personal Google Drive files.
 */

import {
  type CryptoAdapter,
  type EncryptedEnvelope,
  VaultIntegrityError,
  type VaultKeyInput,
  decryptJsonPayload,
  encryptJsonPayload,
  isValidEncryptedEnvelope,
} from './cryptoVault.ts';
import {
  type MergeOptions,
  type MergeResult,
  type SyncSnapshot,
  mergeSnapshots,
} from './mergeEngine.ts';

export const DRIVE_APPDATA_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata';
export const SNAPSHOT_FILE_NAME = 'rewire_snapshot_v1.enc';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT =
  'https://www.googleapis.com/upload/drive/v3/files';

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  statusText?: string;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
) => Promise<FetchResponseLike>;

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export interface GoogleDriveAppDataClientConfig {
  getAccessToken: () => Promise<string>;
  fetchFn?: FetchLike;
  fileName?: string;
}

export class DriveApiError extends Error {
  readonly status: number;
  readonly responseBody: string;

  constructor(message: string, status: number, responseBody = '') {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
    this.responseBody = responseBody;
  }
}

function resolveFetch(provided?: FetchLike): FetchLike {
  if (provided) return provided;
  const candidate = (globalThis as { fetch?: unknown }).fetch;
  if (typeof candidate !== 'function') {
    throw new Error(
      'Global fetch is unavailable in this runtime. Provide fetchFn in GoogleDriveAppDataClientConfig.'
    );
  }
  return candidate as FetchLike;
}

function buildMultipartRelatedBody(
  metadata: Record<string, unknown>,
  payloadJson: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/octet-stream',
    '',
    payloadJson,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export class GoogleDriveAppDataClient {
  private readonly getAccessToken: () => Promise<string>;
  private readonly fetchFn: FetchLike;
  private readonly defaultFileName: string;

  constructor(config: GoogleDriveAppDataClientConfig) {
    this.getAccessToken = config.getAccessToken;
    this.fetchFn = resolveFetch(config.fetchFn);
    this.defaultFileName = config.fileName ?? SNAPSHOT_FILE_NAME;
  }

  private async authHeaders(
    extra?: Record<string, string>
  ): Promise<Record<string, string>> {
    const token = await this.getAccessToken();
    if (!token || token.trim().length === 0) {
      throw new DriveApiError('Missing Google OAuth access token.', 401);
    }
    return {
      Authorization: `Bearer ${token}`,
      ...extra,
    };
  }

  private async requestJson<T>(
    url: string,
    init: { method: string; headers?: Record<string, string>; body?: string }
  ): Promise<T> {
    const res = await this.fetchFn(url, init);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new DriveApiError(
        `Google Drive API request failed (${res.status} ${res.statusText ?? ''}): ${url}`,
        res.status,
        text
      );
    }
    return (await res.json()) as T;
  }

  async listAppDataFiles(nameFilter?: string): Promise<DriveFileMetadata[]> {
    const queryParts = ['trashed = false'];
    if (nameFilter) {
      queryParts.push(`name = '${escapeDriveQueryLiteral(nameFilter)}'`);
    }
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,modifiedTime,size)',
      q: queryParts.join(' and '),
      orderBy: 'modifiedTime desc',
      pageSize: '50',
    });

    const headers = await this.authHeaders();
    const data = await this.requestJson<{ files?: DriveFileMetadata[] }>(
      `${DRIVE_FILES_ENDPOINT}?${params.toString()}`,
      { method: 'GET', headers }
    );
    return Array.isArray(data.files) ? data.files : [];
  }

  async findSnapshotFile(
    fileName = this.defaultFileName
  ): Promise<DriveFileMetadata | null> {
    const files = await this.listAppDataFiles(fileName);
    return files.length > 0 ? files[0] : null;
  }

  async uploadSnapshotEnvelope(
    envelope: EncryptedEnvelope,
    fileName = this.defaultFileName
  ): Promise<DriveFileMetadata> {
    const existing = await this.findSnapshotFile(fileName);
    const boundary = `rewire_boundary_${Date.now().toString(36)}`;
    const payloadJson = JSON.stringify(envelope);

    // Note: Google Drive v3 PATCH forbids `parents` in file metadata; only POST sets parents.
    const metadata: Record<string, unknown> = existing
      ? { name: fileName, mimeType: 'application/octet-stream' }
      : {
          name: fileName,
          parents: ['appDataFolder'],
          mimeType: 'application/octet-stream',
        };

    const body = buildMultipartRelatedBody(metadata, payloadJson, boundary);
    const headers = await this.authHeaders({
      'Content-Type': `multipart/related; boundary=${boundary}`,
    });

    const url = existing
      ? `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,modifiedTime,size`
      : `${DRIVE_UPLOAD_ENDPOINT}?uploadType=multipart&fields=id,name,modifiedTime,size`;

    return this.requestJson<DriveFileMetadata>(url, {
      method: existing ? 'PATCH' : 'POST',
      headers,
      body,
    });
  }

  async downloadSnapshotEnvelope(
    fileName = this.defaultFileName
  ): Promise<{ file: DriveFileMetadata; envelope: EncryptedEnvelope } | null> {
    const file = await this.findSnapshotFile(fileName);
    if (!file) {
      return null;
    }

    const headers = await this.authHeaders();
    const url = `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}?alt=media`;
    const res = await this.fetchFn(url, { method: 'GET', headers });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new DriveApiError(
        `Failed to download Drive backup "${file.id}" (${res.status}).`,
        res.status,
        text
      );
    }

    const rawText = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new VaultIntegrityError(
        'Downloaded Drive backup is not valid JSON envelope.'
      );
    }

    if (!isValidEncryptedEnvelope(parsed)) {
      throw new VaultIntegrityError(
        'Downloaded Drive backup does not match the encrypted envelope schema.'
      );
    }

    return { file, envelope: parsed };
  }

  async deleteBackup(
    fileName = this.defaultFileName
  ): Promise<{ deletedCount: number; deletedIds: string[] }> {
    const matches = await this.listAppDataFiles(fileName);
    const deletedIds: string[] = [];

    for (const file of matches) {
      const headers = await this.authHeaders();
      const url = `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`;
      const res = await this.fetchFn(url, { method: 'DELETE', headers });
      if (!res.ok && res.status !== 404) {
        const text = await res.text().catch(() => '');
        throw new DriveApiError(
          `Failed to delete Drive backup "${file.id}" (${res.status}).`,
          res.status,
          text
        );
      }
      deletedIds.push(file.id);
    }

    return { deletedCount: deletedIds.length, deletedIds };
  }

  async purgeAllAppData(): Promise<{
    deletedCount: number;
    deletedIds: string[];
  }> {
    const files = await this.listAppDataFiles();
    const deletedIds: string[] = [];

    for (const file of files) {
      const headers = await this.authHeaders();
      const url = `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`;
      const res = await this.fetchFn(url, { method: 'DELETE', headers });
      if (!res.ok && res.status !== 404) {
        const text = await res.text().catch(() => '');
        throw new DriveApiError(
          `Failed to purge Drive appData file "${file.id}" (${res.status}).`,
          res.status,
          text
        );
      }
      deletedIds.push(file.id);
    }

    return { deletedCount: deletedIds.length, deletedIds };
  }
}

export interface BackupSyncResult {
  uploadedFile: DriveFileMetadata;
  snapshot: SyncSnapshot;
  mergeStats: MergeResult['stats'] | null;
}

/**
 * High-level zero-server sync round-trip:
 * 1. Downloads & decrypts remote snapshot if one exists (aborts cleanly on wrong passphrase).
 * 2. Deterministically merges remote + local records via LWW + tombstones.
 * 3. Re-encrypts merged snapshot with AES-256-GCM and uploads to `appDataFolder`.
 */
export async function syncSnapshotWithGoogleDrive(params: {
  client: GoogleDriveAppDataClient;
  localSnapshot: SyncSnapshot;
  keyInput: VaultKeyInput | Uint8Array;
  mergeOptions?: MergeOptions;
  cryptoAdapter?: CryptoAdapter;
}): Promise<BackupSyncResult> {
  const { client, localSnapshot, keyInput, mergeOptions, cryptoAdapter } = params;
  const remote = await client.downloadSnapshotEnvelope();

  let snapshotToUpload = localSnapshot;
  let mergeStats: MergeResult['stats'] | null = null;

  if (remote) {
    const incomingSnapshot = await decryptJsonPayload<SyncSnapshot>(
      remote.envelope,
      keyInput,
      { cryptoAdapter }
    );
    const mergedResult = mergeSnapshots(
      localSnapshot,
      incomingSnapshot,
      mergeOptions
    );
    snapshotToUpload = mergedResult.merged;
    mergeStats = mergedResult.stats;
  }

  const envelope = await encryptJsonPayload(snapshotToUpload, keyInput, {
    cryptoAdapter,
  });
  const uploadedFile = await client.uploadSnapshotEnvelope(envelope);

  return {
    uploadedFile,
    snapshot: snapshotToUpload,
    mergeStats,
  };
}

/**
 * Lazy runtime helper for React Native builds using `@react-native-google-signin/google-signin`.
 * Avoids static module imports so Node unit tests remain dependency-free.
 */
export function createGoogleSignInTokenProvider(): () => Promise<string> {
  return async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-google-signin/google-signin') as {
      GoogleSignin?: {
        configure: (opts: { scopes: string[] }) => void;
        hasPlayServices: () => Promise<boolean>;
        signIn: () => Promise<unknown>;
        getTokens: () => Promise<{ accessToken: string }>;
      };
    };

    const GoogleSignin = mod?.GoogleSignin;
    if (!GoogleSignin) {
      throw new Error(
        '@react-native-google-signin/google-signin is unavailable in this runtime.'
      );
    }

    GoogleSignin.configure({ scopes: [DRIVE_APPDATA_SCOPE] });
    await GoogleSignin.hasPlayServices();
    await GoogleSignin.signIn();
    const { accessToken } = await GoogleSignin.getTokens();
    return accessToken;
  };
}
