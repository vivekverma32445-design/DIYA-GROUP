import { useEffect, useRef } from 'react';

interface BackEntry {
  id: string;
  priority: number;
  order: number;
  onBack: () => void;
}

type ExitPromptListener = (show: boolean) => void;

let initialized = false;
let nextOrder = 1;
let entries: BackEntry[] = [];
let syncedDepth = 0;
let ignorePopCount = 0;
let reconcileScheduled = false;
let rootGuardArmed = false;
let lastRootBackAt = 0;
let exitToastTimer: number | null = null;
const exitListeners = new Set<ExitPromptListener>();

function notifyExitPrompt(show: boolean) {
  exitListeners.forEach((fn) => fn(show));
}

function getTargetDepth(): number {
  return (rootGuardArmed ? 1 : 0) + entries.length;
}

function sortEntries() {
  entries.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.order - b.order;
  });
}

function reconcileHistoryNow() {
  reconcileScheduled = false;
  if (typeof window === 'undefined') return;

  const targetDepth = getTargetDepth();
  const diff = targetDepth - syncedDepth;

  if (diff > 0) {
    for (let i = 1; i <= diff; i += 1) {
      const d = syncedDepth + i;
      try {
        window.history.pushState(
          { ...(window.history.state || {}), __vdlDepth: d },
          ''
        );
      } catch {
        break;
      }
    }
    syncedDepth = targetDepth;
  } else if (diff < 0) {
    const stepsBack = -diff;
    ignorePopCount += 1;
    syncedDepth = targetDepth;
    try {
      window.history.go(-stepsBack);
    } catch {
      ignorePopCount = Math.max(0, ignorePopCount - 1);
    }
  }
}

function scheduleReconcile() {
  if (reconcileScheduled) return;
  reconcileScheduled = true;
  queueMicrotask(reconcileHistoryNow);
}

function handlePopState(event: PopStateEvent) {
  if (ignorePopCount > 0) {
    ignorePopCount -= 1;
    return;
  }

  const incomingDepth =
    typeof event.state?.__vdlDepth === 'number' ? event.state.__vdlDepth : 0;

  if (incomingDepth >= syncedDepth) {
    syncedDepth = incomingDepth;
    return;
  }

  syncedDepth = incomingDepth;

  if (entries.length > 0) {
    sortEntries();
    const top = entries.pop();
    if (top) {
      // Clear any exit toast if user navigated back inside stack
      notifyExitPrompt(false);
      top.onBack();
      scheduleReconcile();
      return;
    }
  }

  // Root level back press (WhatsApp/YouTube double-back-to-exit pattern)
  if (rootGuardArmed) {
    const now = Date.now();
    if (now - lastRootBackAt < 2200) {
      lastRootBackAt = 0;
      rootGuardArmed = false;
      notifyExitPrompt(false);
      if (exitToastTimer) {
        window.clearTimeout(exitToastTimer);
        exitToastTimer = null;
      }
      try {
        window.history.back();
      } catch {
        // allow browser to handle naturally
      }
    } else {
      lastRootBackAt = now;
      notifyExitPrompt(true);
      if (exitToastTimer) {
        window.clearTimeout(exitToastTimer);
      }
      exitToastTimer = window.setTimeout(() => {
        notifyExitPrompt(false);
      }, 2100);
      // Re-arm root guard at depth 1
      scheduleReconcile();
    }
  }
}

function armRootGuardOnInteraction() {
  if (rootGuardArmed) return;
  rootGuardArmed = true;
  scheduleReconcile();
}

export function initBackNavigation(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const existingDepth =
    typeof window.history.state?.__vdlDepth === 'number'
      ? window.history.state.__vdlDepth
      : 0;
  syncedDepth = existingDepth;
  if (typeof window.history.state?.__vdlDepth !== 'number') {
    try {
      window.history.replaceState(
        { ...(window.history.state || {}), __vdlDepth: 0 },
        ''
      );
    } catch {
      // ignore
    }
  }

  window.addEventListener('popstate', handlePopState);
  window.addEventListener('pointerdown', armRootGuardOnInteraction, {
    capture: true,
    passive: true,
  });
  window.addEventListener('keydown', armRootGuardOnInteraction, {
    capture: true,
    passive: true,
  });
}

export function subscribeBackExitPrompt(listener: ExitPromptListener): () => void {
  exitListeners.add(listener);
  return () => {
    exitListeners.delete(listener);
  };
}

/**
 * Registers an active UI step/tab/sub-view/modal with the step-by-step hardware back stack.
 * Priority levels:
 *  10 = Top-level portal screen (student-auth, admin-auth)
 *  20 = Primary tab inside StudentPortal / AdminConsole (non-home/non-dashboard)
 *  30 = Sub-view or form screen (auth register tab, profile sub-screen, QR registration form)
 *  40 = Modal / scanner / dialog / receipt
 *  50 = Fullscreen image / QR zoom overlay
 */
export function useBackStep(
  isActive: boolean,
  onBack: () => void,
  priority: number,
  keyId: string
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    initBackNavigation();
    if (!isActive) return;

    const entryId = `${keyId}-${nextOrder}`;
    const entry: BackEntry = {
      id: entryId,
      priority,
      order: nextOrder++,
      onBack: () => onBackRef.current(),
    };

    entries.push(entry);
    sortEntries();
    scheduleReconcile();

    return () => {
      const idx = entries.findIndex((item) => item.id === entryId);
      if (idx !== -1) {
        entries.splice(idx, 1);
        scheduleReconcile();
      }
    };
  }, [isActive, priority, keyId]);
}
