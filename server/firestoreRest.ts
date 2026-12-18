import type {
  Announcement,
  AttendanceRecord,
  CompetitionRegistration,
  CompetitionStaffRegistration,
  Complaint,
  CyberCafeInquiry,
  CyberCafeSettings,
  LibrarySettings,
  PaymentRecord,
  RegistrationRequest,
  SeatLock,
  Shift,
} from '../src/types.ts';
import {
  COLLECTIONS,
  META_COLLECTION,
  META_DOC_ID,
  applyDbMigrations,
  buildDesiredDocMap,
  createSeedDatabase,
} from './dbHelpers.ts';
import type {
  DatabaseState,
  RuntimeEnv,
  SessionRecord,
  StaffPortalAccessConfig,
  StaffPortalSession,
  StorageBackend,
  StoredPasswordRequest,
  StoredUser,
} from './dbTypes.ts';

interface ParsedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

interface FirestoreValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Isolate-level caches (preserved across warm requests on Cloudflare Pages Functions)
const accessTokenCache = new Map<string, { token: string; expiresAtMs: number }>();
const cryptoKeyCache = new Map<string, CryptoKey>();
let cachedProjectKey: string | null = null;
let cachedState: DatabaseState | null = null;
let cachedMetaUpdatedAt: string | null = null;
const lastSyncedDocs = new Map<string, string>();
let mutexQueue: Promise<unknown> = Promise.resolve();

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? textEncoder.encode(input) : input;
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64DecodeToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseServiceAccountFromEnv(env: RuntimeEnv): {
  creds: ParsedServiceAccount | null;
  note: string;
} {
  const rawJsonOrB64 = (env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (rawJsonOrB64) {
    try {
      let jsonStr = rawJsonOrB64;
      if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
        jsonStr = JSON.parse(jsonStr) as string;
      }
      if (!jsonStr.trim().startsWith('{')) {
        jsonStr = textDecoder.decode(base64DecodeToBytes(jsonStr.trim()));
      }
      const parsed = JSON.parse(jsonStr) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const projectId = (parsed.project_id || parsed.projectId || '').trim();
      const clientEmail = (parsed.client_email || parsed.clientEmail || '').trim();
      const privateKey = (parsed.private_key || parsed.privateKey || '').replace(/\\n/g, '\n').trim();
      if (projectId && clientEmail && privateKey) {
        return { creds: { projectId, clientEmail, privateKey }, note: `Connected (${projectId})` };
      }
      return {
        creds: null,
        note: 'FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email, or private_key.',
      };
    } catch (err) {
      return {
        creds: null,
        note: `Parse error: ${err instanceof Error ? err.message : 'invalid JSON'}`,
      };
    }
  }

  const projectId = (env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (projectId && clientEmail && privateKey) {
    return { creds: { projectId, clientEmail, privateKey }, note: `Connected (${projectId})` };
  }

  return {
    creds: null,
    note: 'FIREBASE_SERVICE_ACCOUNT env var is not configured.',
  };
}

async function importServiceAccountKey(pem: string): Promise<CryptoKey> {
  const cached = cryptoKeyCache.get(pem);
  if (cached) return cached;

  const pemBody = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const derBytes = base64DecodeToBytes(pemBody);
  const key = await globalThis.crypto.subtle.importKey(
    'pkcs8',
    derBytes.buffer as ArrayBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  cryptoKeyCache.set(pem, key);
  return key;
}

async function getGoogleAccessToken(creds: ParsedServiceAccount): Promise<string> {
  const cacheKey = `${creds.projectId}:${creds.clientEmail}`;
  const cached = accessTokenCache.get(cacheKey);
  const nowMs = Date.now();
  if (cached && cached.expiresAtMs - 120_000 > nowMs) {
    return cached.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );
  const signingInput = `${header}.${payload}`;
  const cryptoKey = await importServiceAccountKey(creds.privateKey);
  const sigBuf = await globalThis.crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    textEncoder.encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: jwt,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to obtain Google OAuth token.');
  }

  const ttlMs = Math.max(300, Number(data.expires_in || 3600)) * 1000;
  accessTokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAtMs: nowMs + ttlMs,
  });
  return data.access_token;
}

function encodeValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val) && Math.abs(val) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((x) => x !== undefined).map((x) => encodeValue(x)),
      },
    };
  }
  if (typeof val === 'object') {
    return {
      mapValue: {
        fields: encodeFields(val as Record<string, unknown>),
      },
    };
  }
  return { stringValue: String(val) };
}

function encodeFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    fields[k] = encodeValue(v);
  }
  return fields;
}

function decodeValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => decodeValue(item));
  }
  if ('mapValue' in val) {
    return decodeFields(val.mapValue?.fields || {});
  }
  return undefined;
}

function decodeFields(fields: Record<string, FirestoreValue> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeValue(v);
  }
  return out;
}

function firestoreBaseUrl(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

async function getFirestoreDoc(
  creds: ParsedServiceAccount,
  collection: string,
  docId: string
): Promise<Record<string, unknown> | null> {
  const token = await getGoogleAccessToken(creds);
  const url = `${firestoreBaseUrl(creds.projectId)}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  const data = (await res.json().catch(() => ({}))) as FirestoreDocument & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Firestore get failed (${res.status})`);
  }
  return decodeFields(data.fields || {});
}

async function listFirestoreCollection<T>(
  creds: ParsedServiceAccount,
  collection: string
): Promise<T[]> {
  const items: T[] = [];
  let pageToken = '';

  while (true) {
    const token = await getGoogleAccessToken(creds);
    const params = new URLSearchParams({ pageSize: '300' });
    if (pageToken) params.set('pageToken', pageToken);
    const url = `${firestoreBaseUrl(creds.projectId)}/${encodeURIComponent(collection)}?${params.toString()}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) break;
    const data = (await res.json().catch(() => ({}))) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(data.error?.message || `Firestore list ${collection} failed (${res.status})`);
    }
    for (const doc of data.documents || []) {
      items.push(decodeFields(doc.fields || {}) as T);
    }
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return items;
}

async function commitFirestoreStateDiff(
  creds: ParsedServiceAccount,
  state: DatabaseState,
  updatedAtIso: string
): Promise<void> {
  const desiredMap = buildDesiredDocMap(state, updatedAtIso);
  const ops: Array<{ type: 'set' | 'delete'; key: string; serialized?: string; data?: Record<string, unknown> }> = [];

  for (const [key, data] of desiredMap.entries()) {
    const serialized = JSON.stringify(data);
    if (lastSyncedDocs.get(key) !== serialized) {
      ops.push({ type: 'set', key, serialized, data });
    }
  }
  for (const existingKey of lastSyncedDocs.keys()) {
    if (!desiredMap.has(existingKey)) {
      ops.push({ type: 'delete', key: existingKey });
    }
  }

  if (ops.length === 0) return;

  const docRoot = `projects/${creds.projectId}/databases/(default)/documents`;
  const commitUrl = `https://firestore.googleapis.com/v1/${docRoot}:commit`;
  const BATCH_LIMIT = 450;

  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_LIMIT);
    const writes = chunk.map((op) => {
      const [col, docId] = op.key.split('/');
      const name = `${docRoot}/${col}/${docId}`;
      if (op.type === 'set' && op.data) {
        return {
          update: {
            name,
            fields: encodeFields(op.data),
          },
        };
      }
      return { delete: name };
    });

    let lastErr: unknown;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const token = await getGoogleAccessToken(creds);
        const res = await fetch(commitUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ writes }),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(errBody.error?.message || `Firestore commit failed (${res.status})`);
        }
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
    if (lastErr) throw lastErr;

    for (const op of chunk) {
      if (op.type === 'set' && op.serialized !== undefined) {
        lastSyncedDocs.set(op.key, op.serialized);
      } else {
        lastSyncedDocs.delete(op.key);
      }
    }
  }

  cachedMetaUpdatedAt = updatedAtIso;
}

async function fetchFullState(
  creds: ParsedServiceAccount,
  env: RuntimeEnv
): Promise<{ state: DatabaseState; version: string }> {
  const metaDoc = await getFirestoreDoc(creds, META_COLLECTION, META_DOC_ID);
  if (!metaDoc) {
    const seeded = await createSeedDatabase(env);
    lastSyncedDocs.clear();
    const updatedAt = new Date().toISOString();
    await commitFirestoreStateDiff(creds, seeded, updatedAt);
    cachedState = seeded;
    cachedMetaUpdatedAt = updatedAt;
    return { state: seeded, version: updatedAt };
  }

  const meta = metaDoc as {
    settings: LibrarySettings;
    cafeSettings?: CyberCafeSettings;
    shifts: Shift[];
    receiptCounter: number;
    competitionCounter?: number;
    competitionStaffCounter?: number;
    competitionCertificateCounter?: number;
    staffPortalAccess?: StaffPortalAccessConfig | null;
    staffPortalSessions?: StaffPortalSession[];
    sacAuditLogs?: DatabaseState['sacAuditLogs'];
    sacRoleAccounts?: DatabaseState['sacRoleAccounts'];
    updatedAt?: string;
  };
  const remoteUpdatedAt = String(meta.updatedAt || '');

  if (cachedState && cachedMetaUpdatedAt && remoteUpdatedAt && cachedMetaUpdatedAt === remoteUpdatedAt) {
    return { state: cachedState, version: remoteUpdatedAt };
  }

  const [
    users,
    seatLocks,
    regs,
    payments,
    att,
    cmp,
    ann,
    pr,
    sessions,
    compRegs,
    compStaff,
    cafeInquiries,
  ] = await Promise.all([
    listFirestoreCollection<StoredUser>(creds, COLLECTIONS.users),
    listFirestoreCollection<SeatLock>(creds, COLLECTIONS.seatLocks),
    listFirestoreCollection<RegistrationRequest>(creds, COLLECTIONS.registrations),
    listFirestoreCollection<PaymentRecord>(creds, COLLECTIONS.payments),
    listFirestoreCollection<AttendanceRecord>(creds, COLLECTIONS.attendance),
    listFirestoreCollection<Complaint>(creds, COLLECTIONS.complaints),
    listFirestoreCollection<Announcement>(creds, COLLECTIONS.announcements),
    listFirestoreCollection<StoredPasswordRequest>(creds, COLLECTIONS.passwordRequests),
    listFirestoreCollection<SessionRecord>(creds, COLLECTIONS.sessions),
    listFirestoreCollection<CompetitionRegistration>(creds, COLLECTIONS.competitionRegistrations),
    listFirestoreCollection<CompetitionStaffRegistration>(creds, COLLECTIONS.competitionStaffRegistrations),
    listFirestoreCollection<CyberCafeInquiry>(creds, COLLECTIONS.cafeInquiries),
  ]);

  const sortDescByCreatedAt = <T extends { createdAt?: string }>(items: T[]): T[] =>
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const state: DatabaseState = {
    settings: meta.settings,
    cafeSettings: meta.cafeSettings,
    shifts: meta.shifts || [],
    receiptCounter: Number(meta.receiptCounter || 1001),
    competitionCounter: Number(meta.competitionCounter || 1001),
    competitionStaffCounter: Number(meta.competitionStaffCounter || 101),
    competitionCertificateCounter: Number(meta.competitionCertificateCounter || 1),
    staffPortalAccess: meta.staffPortalAccess || undefined,
    staffPortalSessions: Array.isArray(meta.staffPortalSessions) ? meta.staffPortalSessions : [],
    sacAuditLogs: Array.isArray(meta.sacAuditLogs) ? meta.sacAuditLogs : [],
    sacRoleAccounts: Array.isArray(meta.sacRoleAccounts) ? meta.sacRoleAccounts : [],
    users,
    seatLocks,
    registrationRequests: sortDescByCreatedAt(regs),
    payments: sortDescByCreatedAt(payments),
    attendance: att.sort((a, b) => (b.checkInTime || '').localeCompare(a.checkInTime || '')),
    complaints: sortDescByCreatedAt(cmp),
    announcements: sortDescByCreatedAt(ann),
    passwordRequests: sortDescByCreatedAt(pr),
    sessions,
    competitionRegistrations: sortDescByCreatedAt(compRegs),
    competitionStaffRegistrations: sortDescByCreatedAt(compStaff),
    cafeInquiries: sortDescByCreatedAt(cafeInquiries),
  };

  lastSyncedDocs.clear();
  const baseSnapshot = buildDesiredDocMap(state, remoteUpdatedAt || new Date().toISOString());
  for (const [key, docData] of baseSnapshot.entries()) {
    lastSyncedDocs.set(key, JSON.stringify(docData));
  }

  const migrated = await applyDbMigrations(state, env);
  let effectiveVersion = remoteUpdatedAt || new Date().toISOString();
  if (migrated) {
    effectiveVersion = new Date().toISOString();
    await commitFirestoreStateDiff(creds, state, effectiveVersion);
  }

  cachedState = state;
  cachedMetaUpdatedAt = effectiveVersion;
  return { state, version: effectiveVersion };
}

export function createFirestoreRestBackend(env: RuntimeEnv): StorageBackend {
  const { creds, note } = parseServiceAccountFromEnv(env);
  if (!creds) {
    throw new Error(
      `Cloud Firestore credentials missing or invalid in Cloudflare environment: ${note}`
    );
  }

  const projectKey = `${creds.projectId}:${creds.clientEmail}`;
  if (cachedProjectKey !== projectKey) {
    cachedProjectKey = projectKey;
    cachedState = null;
    cachedMetaUpdatedAt = null;
    lastSyncedDocs.clear();
  }

  const getState = async (): Promise<DatabaseState> => {
    const { state } = await fetchFullState(creds, env);
    return state;
  };

  const mutate = <T>(fn: (db: DatabaseState) => Promise<T> | T): Promise<T> => {
    const next = mutexQueue.then(async () => {
      const { state } = await fetchFullState(creds, env);
      const working = structuredClone(state);
      const result = await fn(working);
      const updatedAtIso = new Date().toISOString();
      await commitFirestoreStateDiff(creds, working, updatedAtIso);
      cachedState = working;
      cachedMetaUpdatedAt = updatedAtIso;
      return result;
    });
    mutexQueue = next.catch(() => undefined);
    return next;
  };

  const persistBackgroundUpdates = async (db: DatabaseState): Promise<void> => {
    const updatedAtIso = new Date().toISOString();
    await commitFirestoreStateDiff(creds, db, updatedAtIso);
    cachedState = db;
    cachedMetaUpdatedAt = updatedAtIso;
  };

  const getSyncVersion = async (): Promise<string> => {
    const metaDoc = await getFirestoreDoc(creds, META_COLLECTION, META_DOC_ID);
    if (metaDoc && typeof metaDoc.updatedAt === 'string' && metaDoc.updatedAt) {
      return metaDoc.updatedAt;
    }
    return cachedMetaUpdatedAt || '1';
  };

  return {
    runtimeName: 'cloudflare-pages',
    storageType: 'firestore',
    statusNote: note,
    projectId: creds.projectId,
    getState,
    mutate,
    persistBackgroundUpdates,
    getSyncVersion,
    getStorageBytes: (db: DatabaseState) => textEncoder.encode(JSON.stringify(db)).byteLength,
  };
}
