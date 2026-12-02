import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

export interface VaultCardPlaintextPayload {
  fullNumber: string;
  expiry: string;
  cvv: string;
  holderName?: string;
  pin?: string;
  accountNumber?: string;
  ifsc?: string;
  notes?: string;
}

export interface EncryptedVaultBlob {
  ciphertext_b64: string;
  iv_b64: string;
  salt_b64: string;
  kdf_version: number;
  key_version: number;
}

export const DEMO_VAULT_PASSPHRASE = 'finvault-demo';
const PBKDF2_ITERATIONS = 150000;

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function utf8Encode(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    out[i] = encoded.charCodeAt(i);
  }
  return out;
}

function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return decodeURIComponent(escape(binary));
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1]! : 0;
    const b2 = hasB2 ? bytes[i + 2]! : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(triple >>> 18) & 63];
    out += BASE64_CHARS[(triple >>> 12) & 63];
    out += hasB1 ? BASE64_CHARS[(triple >>> 6) & 63] : '=';
    out += hasB2 ? BASE64_CHARS[triple & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const padLen = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLen = ((clean.length * 3) >>> 2) - padLen;
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i] || 'A');
    const c1 = BASE64_CHARS.indexOf(clean[i + 1] || 'A');
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2] || 'A');
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3] || 'A');
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 16) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = (triple >>> 8) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = triple & 0xff;
  }
  return out;
}

function getSecureRandomBytes(length: number): Uint8Array {
  try {
    const expoCrypto = require('expo-crypto') as typeof import('expo-crypto');
    if (expoCrypto && typeof expoCrypto.getRandomBytes === 'function') {
      return expoCrypto.getRandomBytes(length);
    }
  } catch {
    // Fallback below when running outside native Expo runtime
  }
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(length);
    globalThis.crypto.getRandomValues(arr);
    return arr;
  }
  throw new Error('Secure CSPRNG unavailable for Vault encryption.');
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8Encode(passphrase), salt, {
    c: PBKDF2_ITERATIONS,
    dkLen: 32,
    asyncTick: 10,
  });
}

/**
 * Encrypts Vault card payload using PBKDF2-HMAC-SHA256 (150k iterations) + AES-256-GCM.
 * Compatible byte-for-byte with Web Crypto API (`apps/web/src/lib/crypto/vault.ts`).
 */
export async function encryptVaultSecretPayload(
  passphrase: string,
  payload: VaultCardPlaintextPayload
): Promise<EncryptedVaultBlob> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Vault passphrase must be at least 4 characters.');
  }
  const salt = getSecureRandomBytes(16);
  const iv = getSecureRandomBytes(12);
  const key = await deriveAesKey(passphrase, salt);
  const cipher = gcm(key, iv);
  const ciphertextWithTag = cipher.encrypt(utf8Encode(JSON.stringify(payload)));

  return {
    ciphertext_b64: bytesToBase64(ciphertextWithTag),
    iv_b64: bytesToBase64(iv),
    salt_b64: bytesToBase64(salt),
    kdf_version: 1,
    key_version: 1,
  };
}

export async function decryptVaultSecretPayload(
  passphrase: string,
  blob: Pick<EncryptedVaultBlob, 'ciphertext_b64' | 'iv_b64' | 'salt_b64'>
): Promise<VaultCardPlaintextPayload> {
  if (!passphrase) {
    throw new Error('Vault passphrase is required to decrypt card secrets.');
  }
  const salt = base64ToBytes(blob.salt_b64);
  const iv = base64ToBytes(blob.iv_b64);
  const ciphertext = base64ToBytes(blob.ciphertext_b64);
  const key = await deriveAesKey(passphrase, salt);

  try {
    const cipher = gcm(key, iv);
    const plaintextBytes = cipher.decrypt(ciphertext);
    return JSON.parse(utf8Decode(plaintextBytes)) as VaultCardPlaintextPayload;
  } catch {
    throw new Error('Incorrect vault passphrase or corrupted ciphertext.');
  }
}

export async function encryptGenericPayload(
  passphrase: string,
  payload: unknown
): Promise<EncryptedVaultBlob> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = getSecureRandomBytes(16);
  const iv = getSecureRandomBytes(12);
  const key = await deriveAesKey(passphrase, salt);
  const cipher = gcm(key, iv);
  const ciphertextWithTag = cipher.encrypt(utf8Encode(JSON.stringify(payload)));

  return {
    ciphertext_b64: bytesToBase64(ciphertextWithTag),
    iv_b64: bytesToBase64(iv),
    salt_b64: bytesToBase64(salt),
    kdf_version: 1,
    key_version: 1,
  };
}

export async function decryptGenericPayload<T = unknown>(
  passphrase: string,
  blob: Pick<EncryptedVaultBlob, 'ciphertext_b64' | 'iv_b64' | 'salt_b64'>
): Promise<T> {
  if (!passphrase) {
    throw new Error('Passphrase is required to decrypt backup.');
  }
  const salt = base64ToBytes(blob.salt_b64);
  const iv = base64ToBytes(blob.iv_b64);
  const ciphertext = base64ToBytes(blob.ciphertext_b64);
  const key = await deriveAesKey(passphrase, salt);

  try {
    const cipher = gcm(key, iv);
    const plaintextBytes = cipher.decrypt(ciphertext);
    return JSON.parse(utf8Decode(plaintextBytes)) as T;
  } catch {
    throw new Error('Incorrect passphrase or corrupted .finvault backup.');
  }
}

export function formatCardDigitsGrouped(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return digits.replace(/(.{4})/g, '$1  ').trim();
}
