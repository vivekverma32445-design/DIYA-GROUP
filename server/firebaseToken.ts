// Pure Web Crypto Firebase ID Token verifier (compatible with both Node.js and Cloudflare Workers)

interface GoogleJwk {
  kty: string;
  alg?: string;
  use?: string;
  kid?: string;
  n?: string;
  e?: string;
}

interface JwkCache {
  keys: Map<string, CryptoKey>;
  expiresAtMs: number;
}

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cachedJwks: JwkCache | null = null;

function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const bin = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function parseJsonBase64Url<T>(segment: string): T | null {
  try {
    const bytes = base64UrlDecode(segment);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const secs = Number(match[1]);
  if (!Number.isFinite(secs) || secs <= 0) return 300;
  return Math.min(3600, Math.max(60, secs));
}

async function fetchGooglePublicKeys(forceRefresh = false): Promise<Map<string, CryptoKey>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAtMs > now && cachedJwks.keys.size > 0) {
    return cachedJwks.keys;
  }

  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Google Auth public keys (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { keys?: GoogleJwk[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('Google Auth public key set is empty.');
  }

  const map = new Map<string, CryptoKey>();
  for (const jwk of data.keys) {
    if (jwk.kty !== 'RSA' || !jwk.kid || !jwk.n || !jwk.e) continue;
    try {
      const cryptoKey = await globalThis.crypto.subtle.importKey(
        'jwk',
        {
          kty: jwk.kty,
          n: jwk.n,
          e: jwk.e,
          alg: jwk.alg || 'RS256',
          ext: true,
        },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      map.set(jwk.kid, cryptoKey);
    } catch {
      // Skip malformed keys
    }
  }

  const maxAge = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedJwks = { keys: map, expiresAtMs: now + maxAge * 1000 };
  return map;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export function extractFirebaseProjectIdFromEnv(
  backendProjectId: string | null | undefined,
  env: Record<string, string | undefined>
): string | null {
  const direct = (
    backendProjectId ||
    env.FIREBASE_PROJECT_ID ||
    env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  if (direct) return direct;

  const raw = (env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return null;
  try {
    let jsonStr = raw;
    if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
      jsonStr = JSON.parse(jsonStr) as string;
    }
    if (!jsonStr.trim().startsWith('{')) {
      jsonStr = atob(jsonStr.trim());
    }
    const parsed = JSON.parse(jsonStr) as { project_id?: string; projectId?: string };
    return (parsed.project_id || parsed.projectId || '').trim() || null;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseToken> {
  const token = String(idToken || '').trim();
  const projectId = String(expectedProjectId || '').trim();
  if (!projectId) {
    throw new Error('Firebase project ID is not configured on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid verification token format.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;

  const header = parseJsonBase64Url<{ alg?: string; kid?: string }>(headerB64);
  if (!header || header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid verification token header.');
  }

  let keys = await fetchGooglePublicKeys(false);
  let key = keys.get(header.kid);
  if (!key) {
    keys = await fetchGooglePublicKeys(true);
    key = keys.get(header.kid);
  }
  if (!key) {
    throw new Error('Verification token signing key not recognized.');
  }

  const signedBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sigBytes = base64UrlDecode(signatureB64);
  const signatureOk = await globalThis.crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    sigBytes,
    signedBytes
  );
  if (!signatureOk) {
    throw new Error('Verification token signature check failed.');
  }

  const payload = parseJsonBase64Url<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>(payloadB64);
  if (!payload) {
    throw new Error('Invalid verification token payload.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Email verification session expired. Please verify your email again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) {
    throw new Error('Verification token issue time is invalid.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Verification token project mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Verification token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('Verification token subject is invalid.');
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email) {
    throw new Error('Verified email address is missing from token.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Your email is not verified yet. Please click the verification link sent to your email.');
  }

  return {
    uid: payload.sub,
    email,
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}
