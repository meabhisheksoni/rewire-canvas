/**
 * Zero-Server AES-256-GCM Client-Side Encryption Vault (M8)
 *
 * Pure TypeScript using WebCrypto / Node `SubtleCrypto` so payloads are encrypted
 * on-device before leaving for the user's Google Drive `appDataFolder`.
 * Zero Node-only imports; zero developer-server key escrow.
 */

export const ENVELOPE_VERSION = 1 as const;
export const AES_256_KEY_BYTES = 32;
export const GCM_IV_BYTES = 12;
export const PBKDF2_SALT_BYTES = 16;
export const DEFAULT_PBKDF2_ITERATIONS = 100_000;

export type VaultKeyMode = 'device' | 'passphrase';

export interface EncryptedEnvelope {
  version: typeof ENVELOPE_VERSION;
  ivB64: string;
  ciphertextB64: string;
  /** Lowercase SHA-256 hex digest of the decoded ciphertext bytes for fast tamper detection. */
  sha256: string;
  kdf?: 'raw' | 'pbkdf2-sha256';
  saltB64?: string;
  iterations?: number;
}

export interface SubtleCryptoAdapter {
  importKey(
    format: 'raw',
    keyData: Uint8Array,
    algorithm: string | { name: string },
    extractable: boolean,
    keyUsages: readonly ('encrypt' | 'decrypt' | 'deriveBits' | 'deriveKey')[]
  ): Promise<CryptoKey>;
  deriveBits(
    algorithm: {
      name: 'PBKDF2';
      salt: Uint8Array;
      iterations: number;
      hash: 'SHA-256';
    },
    baseKey: CryptoKey,
    length: number
  ): Promise<ArrayBuffer>;
  encrypt(
    algorithm: {
      name: 'AES-GCM';
      iv: Uint8Array;
      additionalData?: Uint8Array;
      tagLength?: number;
    },
    key: CryptoKey,
    data: Uint8Array
  ): Promise<ArrayBuffer>;
  decrypt(
    algorithm: {
      name: 'AES-GCM';
      iv: Uint8Array;
      additionalData?: Uint8Array;
      tagLength?: number;
    },
    key: CryptoKey,
    data: Uint8Array
  ): Promise<ArrayBuffer>;
  digest(algorithm: 'SHA-256', data: Uint8Array): Promise<ArrayBuffer>;
}

export interface CryptoAdapter {
  subtle: SubtleCryptoAdapter;
  getRandomValues<T extends ArrayBufferView>(array: T): T;
}

export class VaultIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultIntegrityError';
  }
}

export class VaultDecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultDecryptionError';
  }
}

export type VaultKeyInput =
  | { mode: 'device'; keyBytes: Uint8Array }
  | { mode: 'passphrase'; passphrase: string; iterations?: number };

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(256).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;

    out += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    out += hasB1 ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_ALPHABET[triplet & 0x3f] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  if (cleaned.length === 0) return new Uint8Array(0);
  if (cleaned.length % 4 !== 0) {
    throw new VaultIntegrityError('Invalid base64 payload length.');
  }

  let padding = 0;
  if (cleaned.endsWith('==')) padding = 2;
  else if (cleaned.endsWith('=')) padding = 1;

  const byteLen = (cleaned.length / 4) * 3 - padding;
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = BASE64_LOOKUP[cleaned.charCodeAt(i)];
    const c1 = BASE64_LOOKUP[cleaned.charCodeAt(i + 1)];
    const ch2 = cleaned.charCodeAt(i + 2);
    const ch3 = cleaned.charCodeAt(i + 3);
    const c2 = ch2 === 61 ? 0 : BASE64_LOOKUP[ch2];
    const c3 = ch3 === 61 ? 0 : BASE64_LOOKUP[ch3];

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new VaultIntegrityError('Invalid base64 character in envelope.');
    }

    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLen) out[outIdx++] = (triplet >> 16) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = (triplet >> 8) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function resolveCryptoAdapter(provided?: CryptoAdapter): CryptoAdapter {
  if (provided) return provided;
  const candidate = (globalThis as { crypto?: unknown }).crypto as
    | CryptoAdapter
    | undefined;
  if (
    !candidate ||
    typeof candidate.getRandomValues !== 'function' ||
    !candidate.subtle
  ) {
    throw new Error(
      'WebCrypto SubtleCrypto is unavailable in this runtime. Inject a CryptoAdapter.'
    );
  }
  return candidate;
}

export function generateVaultKeyBytes(cryptoAdapter?: CryptoAdapter): Uint8Array {
  const crypto = resolveCryptoAdapter(cryptoAdapter);
  const key = new Uint8Array(AES_256_KEY_BYTES);
  crypto.getRandomValues(key);
  return key;
}

export function generateVaultKeyB64(cryptoAdapter?: CryptoAdapter): string {
  return bytesToBase64(generateVaultKeyBytes(cryptoAdapter));
}

export async function computeSha256Hex(
  data: Uint8Array,
  cryptoAdapter?: CryptoAdapter
): Promise<string> {
  const crypto = resolveCryptoAdapter(cryptoAdapter);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function deriveKeyFromPassphrase(
  passphrase: string,
  options?: {
    saltBytes?: Uint8Array;
    saltB64?: string;
    iterations?: number;
    cryptoAdapter?: CryptoAdapter;
  }
): Promise<{ keyBytes: Uint8Array; saltB64: string; iterations: number }> {
  const normalized = passphrase;
  if (!normalized || normalized.length === 0) {
    throw new VaultIntegrityError('Recovery passphrase cannot be empty.');
  }

  const crypto = resolveCryptoAdapter(options?.cryptoAdapter);
  const iterations = options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < 10_000) {
    throw new VaultIntegrityError(
      `PBKDF2 iteration count must be an integer >= 10000 (received ${iterations}).`
    );
  }

  let saltBytes: Uint8Array;
  if (options?.saltBytes) {
    saltBytes = options.saltBytes;
  } else if (options?.saltB64) {
    saltBytes = base64ToBytes(options.saltB64);
  } else {
    saltBytes = new Uint8Array(PBKDF2_SALT_BYTES);
    crypto.getRandomValues(saltBytes);
  }

  if (saltBytes.length < 8) {
    throw new VaultIntegrityError('PBKDF2 salt must be at least 8 bytes.');
  }

  const encoder = new TextEncoder();
  const passphraseBytes = encoder.encode(normalized);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    passphraseBytes,
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    AES_256_KEY_BYTES * 8
  );

  return {
    keyBytes: new Uint8Array(derivedBits),
    saltB64: bytesToBase64(saltBytes),
    iterations,
  };
}

function buildEnvelopeAad(
  version: number,
  kdf: 'raw' | 'pbkdf2-sha256',
  saltB64?: string,
  iterations?: number
): Uint8Array {
  const header = `rewire-vault:v${version}:${kdf}:${saltB64 ?? ''}:${iterations ?? 0}`;
  return new TextEncoder().encode(header);
}

function assertValidAes256Key(keyBytes: Uint8Array): void {
  if (keyBytes.length !== AES_256_KEY_BYTES) {
    throw new VaultIntegrityError(
      `AES-256-GCM requires a 32-byte key (received ${keyBytes.length} bytes).`
    );
  }
}

export async function encryptBytes(
  plaintext: Uint8Array,
  keyInput: VaultKeyInput | Uint8Array,
  options?: { cryptoAdapter?: CryptoAdapter }
): Promise<EncryptedEnvelope> {
  const crypto = resolveCryptoAdapter(options?.cryptoAdapter);

  let keyBytes: Uint8Array;
  let kdf: 'raw' | 'pbkdf2-sha256' = 'raw';
  let saltB64: string | undefined;
  let iterations: number | undefined;

  if (keyInput instanceof Uint8Array) {
    keyBytes = keyInput;
  } else if (keyInput.mode === 'device') {
    keyBytes = keyInput.keyBytes;
  } else {
    kdf = 'pbkdf2-sha256';
    const derived = await deriveKeyFromPassphrase(keyInput.passphrase, {
      iterations: keyInput.iterations,
      cryptoAdapter: crypto,
    });
    keyBytes = derived.keyBytes;
    saltB64 = derived.saltB64;
    iterations = derived.iterations;
  }

  assertValidAes256Key(keyBytes);

  const iv = new Uint8Array(GCM_IV_BYTES);
  crypto.getRandomValues(iv);

  const aesKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const aad = buildEnvelopeAad(ENVELOPE_VERSION, kdf, saltB64, iterations);
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    aesKey,
    plaintext
  );

  const ciphertextBytes = new Uint8Array(cipherBuf);
  const sha256 = await computeSha256Hex(ciphertextBytes, crypto);

  const envelope: EncryptedEnvelope = {
    version: ENVELOPE_VERSION,
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(ciphertextBytes),
    sha256,
    kdf,
  };

  if (saltB64 !== undefined) {
    envelope.saltB64 = saltB64;
  }
  if (iterations !== undefined) {
    envelope.iterations = iterations;
  }

  return envelope;
}

export function isValidEncryptedEnvelope(
  candidate: unknown
): candidate is EncryptedEnvelope {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return (
    obj.version === ENVELOPE_VERSION &&
    typeof obj.ivB64 === 'string' &&
    typeof obj.ciphertextB64 === 'string' &&
    typeof obj.sha256 === 'string'
  );
}

export async function decryptBytes(
  envelope: EncryptedEnvelope,
  keyInput: VaultKeyInput | Uint8Array,
  options?: { cryptoAdapter?: CryptoAdapter }
): Promise<Uint8Array> {
  if (!isValidEncryptedEnvelope(envelope)) {
    throw new VaultIntegrityError(
      'Malformed encrypted envelope: missing required fields or unsupported version.'
    );
  }

  const crypto = resolveCryptoAdapter(options?.cryptoAdapter);
  const iv = base64ToBytes(envelope.ivB64);
  if (iv.length !== GCM_IV_BYTES) {
    throw new VaultIntegrityError(
      `Invalid AES-GCM IV length: expected ${GCM_IV_BYTES} bytes, got ${iv.length}.`
    );
  }

  const ciphertextBytes = base64ToBytes(envelope.ciphertextB64);
  if (ciphertextBytes.length < 16) {
    throw new VaultIntegrityError(
      'Ciphertext is shorter than the required 16-byte GCM authentication tag.'
    );
  }

  const actualSha256 = await computeSha256Hex(ciphertextBytes, crypto);
  if (actualSha256 !== envelope.sha256.toLowerCase()) {
    throw new VaultIntegrityError(
      'Envelope integrity check failed: ciphertext SHA-256 mismatch (tampered or corrupted).'
    );
  }

  const envelopeKdf = envelope.kdf ?? 'raw';
  let keyBytes: Uint8Array;

  if (keyInput instanceof Uint8Array) {
    keyBytes = keyInput;
  } else if (keyInput.mode === 'device') {
    keyBytes = keyInput.keyBytes;
  } else {
    if (envelopeKdf !== 'pbkdf2-sha256' || !envelope.saltB64) {
      throw new VaultDecryptionError(
        'Envelope is not passphrase-encrypted or is missing PBKDF2 salt.'
      );
    }
    const derived = await deriveKeyFromPassphrase(keyInput.passphrase, {
      saltB64: envelope.saltB64,
      iterations: envelope.iterations ?? keyInput.iterations ?? DEFAULT_PBKDF2_ITERATIONS,
      cryptoAdapter: crypto,
    });
    keyBytes = derived.keyBytes;
  }

  assertValidAes256Key(keyBytes);

  const aesKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );

  const aad = buildEnvelopeAad(
    envelope.version,
    envelopeKdf,
    envelope.saltB64,
    envelope.iterations
  );

  try {
    const plainBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: aad,
        tagLength: 128,
      },
      aesKey,
      ciphertextBytes
    );
    return new Uint8Array(plainBuf);
  } catch {
    throw new VaultDecryptionError(
      'AES-256-GCM authentication failed: wrong key/passphrase or envelope was tampered with.'
    );
  }
}

export async function encryptJsonPayload(
  payload: unknown,
  keyInput: VaultKeyInput | Uint8Array,
  options?: { cryptoAdapter?: CryptoAdapter }
): Promise<EncryptedEnvelope> {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return encryptBytes(bytes, keyInput, options);
}

export async function decryptJsonPayload<T>(
  envelope: EncryptedEnvelope,
  keyInput: VaultKeyInput | Uint8Array,
  options?: { cryptoAdapter?: CryptoAdapter }
): Promise<T> {
  const plainBytes = await decryptBytes(envelope, keyInput, options);
  const json = new TextDecoder().decode(plainBytes);
  try {
    return JSON.parse(json) as T;
  } catch {
    throw new VaultIntegrityError(
      'Decrypted vault payload is not valid JSON.'
    );
  }
}
