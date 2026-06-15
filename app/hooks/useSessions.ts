"use client";

import { useSyncExternalStore, useEffect, useCallback } from "react";
import {
  readAllMeta,
  writeAllMeta,
  createSession,
  renameSession,
  deleteSession,
  bumpUpdatedAt,
  readLastSessionId,
  writeLastSessionId,
  reorderSessions,
  writePayload,
  type SessionMeta,
  type SessionPayload,
} from "@/app/lib/sessions";
import { markDirty, markDeleted, schedulePush } from "@/app/lib/sync";

// ── Sessions list store ──────────────────────────────────────────────────────
const sessionsListeners = new Set<() => void>();
let sessionsCache: SessionMeta[] | null = null;

function notifySessions() {
  sessionsCache = null;
  sessionsListeners.forEach((l) => l());
}

function subscribeSessions(listener: () => void) {
  sessionsListeners.add(listener);
  return () => sessionsListeners.delete(listener);
}

function getSessionsSnapshot(): SessionMeta[] {
  if (sessionsCache === null) sessionsCache = readAllMeta();
  return sessionsCache;
}

const EMPTY_SESSIONS: SessionMeta[] = [];
const getSessionsServerSnapshot = (): SessionMeta[] => EMPTY_SESSIONS;

// ── Active session ID store ──────────────────────────────────────────────────
const activeListeners = new Set<() => void>();
let _activeId: string | null = null;

function notifyActive() {
  activeListeners.forEach((l) => l());
}

function subscribeActive(listener: () => void) {
  activeListeners.add(listener);
  return () => activeListeners.delete(listener);
}

const getActiveSnapshot = () => _activeId;
const getActiveServerSnapshot = () => null;

// ── Quota / storage error store ──────────────────────────────────────────────
const quotaListeners = new Set<() => void>();
let _quotaExceeded = false;

function notifyQuota() {
  quotaListeners.forEach((l) => l());
}

function subscribeQuota(listener: () => void) {
  quotaListeners.add(listener);
  return () => quotaListeners.delete(listener);
}

const getQuotaSnapshot = () => _quotaExceeded;
const getQuotaServerSnapshot = () => false;

// ── Refresh after a remote sync merge (Fix: cloud sync) ──────────────────────
// Called by the sync engine (lib/sync.ts) after pullAndMerge mutates local
// storage. Re-reads metadata and revalidates the active id. Deliberately does
// NOT auto-create an "Untitled" session — first-run bootstrap owns that; doing
// it here would pollute a freshly-synced empty account with a stray sketch.
export function refreshFromStorage(): void {
  sessionsCache = null;
  const all = readAllMeta();
  const valid = all.find((s) => s.id === _activeId);
  if (!valid) {
    _activeId = all.length > 0 ? all[0].id : null;
    if (_activeId) writeLastSessionId(_activeId);
  }
  notifySessions();
  notifyActive();
}

// ── Cross-tab sync (Fix #9) ──────────────────────────────────────────────────
// Re-sync when another browser tab writes to shared localStorage keys.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    // e.key === null means localStorage.clear() was called
    if (e.key === "app_sessions_metadata" || e.key === null) {
      sessionsCache = null;
      notifySessions();
    }
    if (e.key === "app_last_session_id") {
      const newId = e.newValue;
      if (newId !== _activeId) {
        _activeId = newId;
        notifyActive();
      }
    }
  });
}

// ── First-run init flag ──────────────────────────────────────────────────────
// Module-level so only the first useSessions mount triggers bootstrap,
// even if the hook is used by multiple components simultaneously.
let initialized = false;

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useSessions() {
  const sessions = useSyncExternalStore(
    subscribeSessions,
    getSessionsSnapshot,
    getSessionsServerSnapshot,
  );
  const activeId = useSyncExternalStore(
    subscribeActive,
    getActiveSnapshot,
    getActiveServerSnapshot,
  );
  const isQuotaExceeded = useSyncExternalStore(
    subscribeQuota,
    getQuotaSnapshot,
    getQuotaServerSnapshot,
  );

  // Fix #1 & #5: wrap bootstrap in try-catch; reset flag on failure so a
  // subsequent mount (e.g. after an error boundary recovery) can retry.
  useEffect(() => {
    if (initialized) return;
    initialized = true;

    try {
      let all = readAllMeta();
      if (all.length === 0) {
        const session = createSession("Untitled");
        all = [session];
      }
      sessionsCache = null;

      const lastId = readLastSessionId();
      const valid = all.find((s) => s.id === lastId);
      _activeId = valid ? valid.id : all[0].id;
      writeLastSessionId(_activeId);

      notifySessions();
      notifyActive();
    } catch {
      // Storage unavailable or full — allow a retry on next mount.
      initialized = false;
      _quotaExceeded = true;
      notifyQuota();
    }
  }, []);

  const setActiveId = useCallback((id: string) => {
    _activeId = id;
    writeLastSessionId(id);
    notifyActive();
  }, []);

  const addSession = useCallback(() => {
    const session = createSession("Untitled");
    _activeId = session.id;
    writeLastSessionId(session.id);
    notifySessions(); // also clears sessionsCache via notifySessions
    notifyActive();
    markDirty(session.id);
    schedulePush();
    return session;
  }, []);

  // Fix #8: never set sessionsCache to an intermediate value mid-function;
  // always let notifySessions() handle the single authoritative invalidation.
  // Fix #1 (part 2): wrap the fallback createSession call in try-catch too.
  const removeSession = useCallback((id: string) => {
    deleteSession(id);
    markDeleted(id);
    schedulePush();
    if (_activeId === id) {
      const remaining = readAllMeta();
      if (remaining.length === 0) {
        try {
          const fresh = createSession("Untitled");
          _activeId = fresh.id;
        } catch {
          _activeId = null;
          _quotaExceeded = true;
          notifyQuota();
        }
      } else {
        _activeId = remaining[0].id;
      }
      if (_activeId) writeLastSessionId(_activeId);
      notifyActive();
    }
    notifySessions();
  }, []);

  const rename = useCallback((id: string, title: string) => {
    renameSession(id, title);
    notifySessions();
    markDirty(id);
    schedulePush();
  }, []);

  // Fix #3: catch ALL storage errors (SecurityError, JSON errors, etc.),
  // not just QuotaError, and surface them via the existing quota banner.
  const save = useCallback((id: string, payload: SessionPayload) => {
    try {
      writePayload(id, payload);
      bumpUpdatedAt(id);
      notifySessions();
    } catch {
      _quotaExceeded = true;
      notifyQuota();
    }
  }, []);

  const reorder = useCallback((fromIndex: number, toIndex: number) => {
    const all = readAllMeta();
    writeAllMeta(reorderSessions(all, fromIndex, toIndex));
    notifySessions();
  }, []);

  return {
    sessions,
    activeId,
    isQuotaExceeded,
    setActiveId,
    addSession,
    removeSession,
    rename,
    save,
    reorder,
  };
}
