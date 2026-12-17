import { handleApiRequest } from '../../server/apiRouter.ts';
import type { RuntimeEnv } from '../../server/dbTypes.ts';
import { createFirestoreRestBackend } from '../../server/firestoreRest.ts';

interface PagesFunctionContext {
  request: Request;
  env: RuntimeEnv;
  params?: Record<string, string | string[]>;
  waitUntil?: (promise: Promise<unknown>) => void;
  next?: () => Promise<Response>;
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  try {
    const env: RuntimeEnv = context.env || {};
    const backend = createFirestoreRestBackend(env);
    return await handleApiRequest(context.request, backend, env);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server configuration error.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
}
