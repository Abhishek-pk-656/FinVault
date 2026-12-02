'use client';

/**
 * Client-side AES-256-GCM Encryption & PBKDF2 Key Derivation for FinVault Card Vault.
 * Zero plaintext card numbers, CVVs, PINs, or account numbers ever leave the browser.
 */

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

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  usages: KeyUsage[]
): Promise<CryptoKey> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function encryptVaultSecretPayload(
  passphrase: string,
  payload: VaultCardPlaintextPayload
): Promise<EncryptedVaultBlob> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Vault passphrase must be at least 4 characters.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(passphrase, salt, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );

  return {
    ciphertext_b64: bytesToBase64(new Uint8Array(encryptedBuffer)),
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
    throw new Error('Vault passphrase is required to decrypt secrets.');
  }
  const salt = base64ToBytes(blob.salt_b64);
  const iv = base64ToBytes(blob.iv_b64);
  const ciphertext = base64ToBytes(blob.ciphertext_b64);
  const key = await deriveAesGcmKey(passphrase, salt, ['decrypt']);

  try {
    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    const json = new TextDecoder().decode(new Uint8Array(decryptedBuffer));
    return JSON.parse(json) as VaultCardPlaintextPayload;
  } catch {
    throw new Error('Incorrect vault passphrase or corrupted ciphertext.');
  }
}

export function formatCardDigitsGrouped(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return digits.replace(/(.{4})/g, '$1  ').trim();
}

export async function encryptGenericPayload(
  passphrase: string,
  payload: unknown
): Promise<EncryptedVaultBlob> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(passphrase, salt, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );
  return {
    ciphertext_b64: bytesToBase64(new Uint8Array(encryptedBuffer)),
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
  const key = await deriveAesGcmKey(passphrase, salt, ['decrypt']);

  try {
    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    const json = new TextDecoder().decode(new Uint8Array(decryptedBuffer));
    return JSON.parse(json) as T;
  } catch {
    throw new Error('Incorrect backup passphrase or corrupted file.');
  }
}
