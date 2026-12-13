import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type {
  Announcement,
  AttendanceRecord,
  Complaint,
  LibrarySettings,
  PasswordRequest,
  PaymentRecord,
  PublicUser,
  RegistrationRequest,
  SeatLock,
  Shift,
} from '../src/types.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface StoredPasswordRequest extends PasswordRequest {
  newPasswordHash: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  role: 'student' | 'admin';
  createdAt: string;
}

export interface DatabaseState {
  settings: LibrarySettings;
  shifts: Shift[];
  users: StoredUser[];
  seatLocks: SeatLock[];
  registrationRequests: RegistrationRequest[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
  complaints: Complaint[];
  announcements: Announcement[];
  passwordRequests: StoredPasswordRequest[];
  sessions: SessionRecord[];
  receiptCounter: number;
}

interface ParsedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const META_COLLECTION = 'vdl_meta';
const META_DOC_ID = 'config';

const COLLECTIONS = {
  users: 'vdl_users',
  seatLocks: 'vdl_seat_locks',
  registrations: 'vdl_registrations',
  payments: 'vdl_payments',
  attendance: 'vdl_attendance',
  complaints: 'vdl_complaints',
  announcements: 'vdl_announcements',
  passwordRequests: 'vdl_password_requests',
  sessions: 'vdl_sessions',
} as const;

let firestoreInstance: Firestore | null = null;
let configuredProjectId: string | null = null;
let initAttempted = false;
let syncQueue: Promise<void> = Promise.resolve();

// Tracks last synced JSON per "collection/docId" so only changed/deleted docs hit Firestore
const lastSyncedDocs = new Map<string, string>();

let firestoreInitNote: string = 'Not initialized';

function parseServiceAccountFromEnv(): ParsedServiceAccount | null {
  const rawJsonOrB64 = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (rawJsonOrB64) {
    try {
      let jsonStr = rawJsonOrB64;
      // Handle double-quoted or escaped JSON strings if pasted with outer quotes
      if (jsonStr.startsWith('"') && jsonStr.endsWith('"')) {
        jsonStr = JSON.parse(jsonStr) as string;
      }
      if (!jsonStr.trim().startsWith('{')) {
        jsonStr = Buffer.from(jsonStr.trim(), 'base64').toString('utf-8');
      }
      const parsed = JSON.parse(jsonStr) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const projectId = parsed.project_id || parsed.projectId || '';
      const clientEmail = parsed.client_email || parsed.clientEmail || '';
      const privateKey = (parsed.private_key || parsed.privateKey || '').replace(/\\n/g, '\n');
      if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
      }
      firestoreInitNote = 'FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email, or private_key.';
    } catch (err) {
      firestoreInitNote = `Parse error: ${err instanceof Error ? err.message : 'invalid JSON'}`;
      console.error('[Firebase] Failed to parse FIREBASE_SERVICE_ACCOUNT:', firestoreInitNote);
    }
  } else {
    firestoreInitNote = 'FIREBASE_SERVICE_ACCOUNT env var is not present in server runtime.';
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export function getFirestoreStatusNote(): string {
  return firestoreInitNote;
}

export function initFirestoreAdmin(): Firestore | null {
  if (initAttempted) return firestoreInstance;
  initAttempted = true;

  const creds = parseServiceAccountFromEnv();
  if (!creds) {
    return null;
  }

  try {
    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            credential: cert({
              projectId: creds.projectId,
              clientEmail: creds.clientEmail,
              privateKey: creds.privateKey,
            }),
            projectId: creds.projectId,
          });

    const db = getFirestore(app);
    db.settings({ ignoreUndefinedProperties: true });
    firestoreInstance = db;
    configuredProjectId = creds.projectId;
    firestoreInitNote = `Connected (${creds.projectId})`;
    console.log(`[Firebase] Connected to Cloud Firestore (project: ${creds.projectId})`);
    return firestoreInstance;
  } catch (err) {
    firestoreInitNote = `Init error: ${err instanceof Error ? err.message : 'unknown'}`;
    console.error('[Firebase] Initialization failed:', firestoreInitNote);
    firestoreInstance = null;
    configuredProjectId = null;
    return null;
  }
}

export function isFirestoreEnabled(): boolean {
  return firestoreInstance !== null;
}

export function getFirestoreProjectId(): string | null {
  return configuredProjectId;
}

function buildDesiredDocMap(state: DatabaseState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();

  map.set(`${META_COLLECTION}/${META_DOC_ID}`, {
    settings: state.settings,
    shifts: state.shifts,
    receiptCounter: state.receiptCounter,
    updatedAt: new Date().toISOString(),
  });

  for (const u of state.users) {
    map.set(`${COLLECTIONS.users}/${u.id}`, { ...u });
  }
  for (const lock of state.seatLocks) {
    const lockId = `${lock.shiftId}_${lock.seatNumber}`;
    map.set(`${COLLECTIONS.seatLocks}/${lockId}`, { ...lock });
  }
  for (const reg of state.registrationRequests) {
    map.set(`${COLLECTIONS.registrations}/${reg.id}`, { ...reg });
  }
  for (const p of state.payments) {
    map.set(`${COLLECTIONS.payments}/${p.id}`, { ...p });
  }
  for (const a of state.attendance) {
    map.set(`${COLLECTIONS.attendance}/${a.id}`, { ...a });
  }
  for (const c of state.complaints) {
    map.set(`${COLLECTIONS.complaints}/${c.id}`, { ...c });
  }
  for (const ann of state.announcements) {
    map.set(`${COLLECTIONS.announcements}/${ann.id}`, { ...ann });
  }
  for (const pr of state.passwordRequests) {
    map.set(`${COLLECTIONS.passwordRequests}/${pr.id}`, { ...pr });
  }
  for (const s of state.sessions) {
    map.set(`${COLLECTIONS.sessions}/${s.token}`, { ...s });
  }

  return map;
}

export async function loadStateFromFirestore(): Promise<DatabaseState | null> {
  const db = initFirestoreAdmin();
  if (!db) return null;

  const metaSnap = await db.collection(META_COLLECTION).doc(META_DOC_ID).get();
  if (!metaSnap.exists) {
    return null;
  }

  const meta = metaSnap.data() as {
    settings: LibrarySettings;
    shifts: Shift[];
    receiptCounter: number;
  };

  const [
    usersSnap,
    locksSnap,
    regsSnap,
    paymentsSnap,
    attSnap,
    cmpSnap,
    annSnap,
    prSnap,
    sessSnap,
  ] = await Promise.all([
    db.collection(COLLECTIONS.users).get(),
    db.collection(COLLECTIONS.seatLocks).get(),
    db.collection(COLLECTIONS.registrations).get(),
    db.collection(COLLECTIONS.payments).get(),
    db.collection(COLLECTIONS.attendance).get(),
    db.collection(COLLECTIONS.complaints).get(),
    db.collection(COLLECTIONS.announcements).get(),
    db.collection(COLLECTIONS.passwordRequests).get(),
    db.collection(COLLECTIONS.sessions).get(),
  ]);

  const sortDescByCreatedAt = <T extends { createdAt?: string }>(items: T[]): T[] =>
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const state: DatabaseState = {
    settings: meta.settings,
    shifts: meta.shifts || [],
    receiptCounter: Number(meta.receiptCounter || 1001),
    users: usersSnap.docs.map((d) => d.data() as StoredUser),
    seatLocks: locksSnap.docs.map((d) => d.data() as SeatLock),
    registrationRequests: sortDescByCreatedAt(
      regsSnap.docs.map((d) => d.data() as RegistrationRequest)
    ),
    payments: sortDescByCreatedAt(paymentsSnap.docs.map((d) => d.data() as PaymentRecord)),
    attendance: attSnap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => (b.checkInTime || '').localeCompare(a.checkInTime || '')),
    complaints: sortDescByCreatedAt(cmpSnap.docs.map((d) => d.data() as Complaint)),
    announcements: sortDescByCreatedAt(annSnap.docs.map((d) => d.data() as Announcement)),
    passwordRequests: sortDescByCreatedAt(
      prSnap.docs.map((d) => d.data() as StoredPasswordRequest)
    ),
    sessions: sessSnap.docs.map((d) => d.data() as SessionRecord),
  };

  lastSyncedDocs.clear();
  const snapshotMap = buildDesiredDocMap(state);
  for (const [key, docData] of snapshotMap.entries()) {
    lastSyncedDocs.set(key, JSON.stringify(docData));
  }

  return state;
}

async function performFirestoreSync(state: DatabaseState): Promise<void> {
  const db = firestoreInstance;
  if (!db) return;

  const desiredMap = buildDesiredDocMap(state);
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

  const BATCH_LIMIT = 450;
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_LIMIT);
    const batch = db.batch();
    for (const op of chunk) {
      const [col, docId] = op.key.split('/');
      const ref = db.collection(col).doc(docId);
      if (op.type === 'set' && op.data) {
        batch.set(ref, op.data);
      } else {
        batch.delete(ref);
      }
    }
    await batch.commit();

    for (const op of chunk) {
      if (op.type === 'set' && op.serialized !== undefined) {
        lastSyncedDocs.set(op.key, op.serialized);
      } else {
        lastSyncedDocs.delete(op.key);
      }
    }
  }
}

export function queueFirestoreSync(state: DatabaseState): Promise<void> {
  if (!firestoreInstance) return Promise.resolve();
  // Deep clone snapshot so async batched write always reflects point-in-time state
  const snapshot = structuredClone(state);
  const next = syncQueue.then(() => performFirestoreSync(snapshot));
  syncQueue = next.catch((err) => {
    console.error('[Firebase] Sync error:', err instanceof Error ? err.message : err);
  });
  return next;
}
