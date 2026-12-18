import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Response as ExpressResponse } from 'express';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest } from './server/apiRouter.ts';
import {
  applyDbMigrations,
  createSeedDatabase,
  pruneExpiredAnnouncements,
} from './server/dbHelpers.ts';
import type { DatabaseState, StorageBackend } from './server/dbTypes.ts';
import {
  getFirestoreProjectId,
  getFirestoreStatusNote,
  initFirestoreAdmin,
  isFirestoreEnabled,
  loadStateFromFirestore,
  queueFirestoreSync,
} from './server/firestoreStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'library-db.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let dbState!: DatabaseState;
let dbQueue: Promise<unknown> = Promise.resolve();
let syncVersion: string = new Date().toISOString();

function saveLocalJsonSync(state: DatabaseState): void {
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    // Ignore local write failures on read-only environments when Firestore is active
  }
}

function saveDatabaseSync(state: DatabaseState): void {
  syncVersion = new Date().toISOString();
  saveLocalJsonSync(state);
  if (isFirestoreEnabled()) {
    void queueFirestoreSync(state);
  }
}

function withDbLock<T>(fn: (db: DatabaseState) => Promise<T> | T): Promise<T> {
  const next = dbQueue.then(async () => {
    const result = await fn(dbState);
    syncVersion = new Date().toISOString();
    saveLocalJsonSync(dbState);
    if (isFirestoreEnabled()) {
      await queueFirestoreSync(dbState);
    }
    return result;
  });
  dbQueue = next.catch(() => undefined);
  return next;
}

async function initPersistentDatabase(): Promise<void> {
  if (!fs.existsSync(DB_FILE)) {
    dbState = await createSeedDatabase(process.env);
    saveLocalJsonSync(dbState);
  } else {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (await applyDbMigrations(parsed, process.env)) {
        saveLocalJsonSync(parsed);
      }
      dbState = parsed;
    } catch {
      dbState = await createSeedDatabase(process.env);
      saveLocalJsonSync(dbState);
    }
  }

  const firestore = initFirestoreAdmin();
  if (!firestore) {
    console.log(
      '[Storage] Using local JSON store (set FIREBASE_SERVICE_ACCOUNT to enable Cloud Firestore).'
    );
    return;
  }

  try {
    const remoteState = await loadStateFromFirestore();
    if (remoteState) {
      const migrated = await applyDbMigrations(remoteState, process.env);
      dbState = remoteState;
      saveLocalJsonSync(dbState);
      if (migrated) {
        await queueFirestoreSync(dbState);
      }
      console.log(`[Firebase] Loaded ${dbState.users.length} users from Cloud Firestore.`);
    } else {
      await queueFirestoreSync(dbState);
      console.log('[Firebase] Initialized Cloud Firestore with initial library data.');
    }
  } catch (err) {
    console.error(
      '[Firebase] Failed to load remote state, continuing with local state:',
      err instanceof Error ? err.message : err
    );
  }
}

// Legacy SSE clients for local Node runtime compatibility
const sseClients = new Set<ExpressResponse>();
function broadcastSync(event: string = 'sync') {
  const payload = `data: ${JSON.stringify({ event, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

const app = express();
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ event: 'connected', ts: Date.now() })}\n\n`);
  sseClients.add(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.use('/api', express.raw({ type: '*/*', limit: '12mb' }), async (req, res) => {
  try {
    const backend: StorageBackend = {
      runtimeName: 'node',
      storageType: isFirestoreEnabled() ? 'firestore' : 'local',
      statusNote: getFirestoreStatusNote(),
      projectId: getFirestoreProjectId(),
      getState: async () => dbState,
      mutate: withDbLock,
      persistBackgroundUpdates: (db) => {
        saveDatabaseSync(db);
      },
      getSyncVersion: async () => syncVersion,
      getStorageBytes: (db) =>
        fs.existsSync(DB_FILE)
          ? fs.statSync(DB_FILE).size
          : Buffer.byteLength(JSON.stringify(db), 'utf-8'),
      saveLocalUpload: async (bytes, ext, prefix) => {
        const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, filename), bytes);
        return `/uploads/${filename}`;
      },
      onBroadcast: (event) => {
        broadcastSync(event);
      },
    };

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item);
      } else {
        headers.set(k, v);
      }
    }

    const fullUrl = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}${req.originalUrl}`;
    const hasBody =
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      Buffer.isBuffer(req.body) &&
      req.body.byteLength > 0;

    const webReq = new Request(fullUrl, {
      method: req.method,
      headers,
      body: hasBody ? new Uint8Array(req.body as Buffer) : undefined,
    });

    const webRes = await handleApiRequest(webReq, backend, process.env);
    res.status(webRes.status);
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.send(outBuf);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  }
});

async function startServer() {
  await initPersistentDatabase();
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      Boolean(process.env.APP_URL);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : { server: httpServer },
        ...(disableHmr ? { ws: false, watch: null } : {}),
      },
      plugins: disableHmr
        ? [
            {
              name: 'disable-vite-hmr-ws',
              transform(code, id) {
                if (
                  id.includes('vite/dist/client/client.mjs') ||
                  id.endsWith('/@vite/client')
                ) {
                  return code.replace(
                    /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                    'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
                  );
                }
                return undefined;
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Diya's Digital Library server running on http://0.0.0.0:${PORT}`);
  });

  setInterval(() => {
    if (dbState && pruneExpiredAnnouncements(dbState)) {
      saveDatabaseSync(dbState);
      broadcastSync('announcement_expired');
    }
  }, 30000);
}

startServer();
