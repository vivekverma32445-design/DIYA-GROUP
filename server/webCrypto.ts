import * as scryptModule from 'scrypt-js';

const scryptNamespace = scryptModule as unknown as {
  scrypt?: typeof scryptModule.scrypt;
  default?: { scrypt?: typeof scryptModule.scrypt };
};
const scryptFn = scryptNamespace.scrypt ?? scryptNamespace.default?.scrypt;

const PBKDF2_PREFIX = 'pbkdf2$';
const DEFAULT_PBKDF2_ITERATIONS = 30000;
const textEncoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export function randomHex(byteLength: number): string {
  return bytesToHex(randomBytes(byteLength));
}

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(b)),
  ]);
  return constantTimeEqualBytes(new Uint8Array(hashA), new Uint8Array(hashB));
}

async function derivePbkdf2Bytes(
  password: string,
  saltHex: string,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: textEncoder.encode(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const saltHex = randomHex(16);
  const derived = await derivePbkdf2Bytes(password, saltHex, DEFAULT_PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}${DEFAULT_PBKDF2_ITERATIONS}$${saltHex}$${bytesToHex(derived)}`;
}

export function needsPasswordRehash(storedHash: string): boolean {
  return !storedHash.startsWith(PBKDF2_PREFIX);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;

  if (storedHash.startsWith(PBKDF2_PREFIX)) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const saltHex = parts[2];
    const hashHex = parts[3];
    if (!Number.isFinite(iterations) || iterations < 1000 || !saltHex || !hashHex) {
      return false;
    }
    const storedBytes = hexToBytes(hashHex);
    if (!storedBytes) return false;
    const derived = await derivePbkdf2Bytes(password, saltHex, iterations);
    return constantTimeEqualBytes(derived, storedBytes);
  }

  // Legacy Node crypto.scryptSync(`${salt}:${hex}`, N=16384, r=8, p=1, dkLen=64)
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;
  const storedBytes = hexToBytes(hash);
  if (!storedBytes || storedBytes.length !== 64) return false;

  if (!scryptFn) {
    throw new Error('scrypt implementation is not available in this runtime.');
  }
  const derived = await scryptFn(
    textEncoder.encode(password),
    textEncoder.encode(salt),
    16384,
    8,
    1,
    64
  );
  return constantTimeEqualBytes(derived, storedBytes);
}
