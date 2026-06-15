import { supabase } from "./supabase";
import { readJSON, writeJSON } from "./storage";
import { debounce } from "./debounce";
import {
  readAllMeta,
  readPayload,
  deleteSession,
  applyRemoteSketch,
  clearAllSessions,
  type SessionMeta,
  type SessionPayload,
} from "./sessions";
import {
  fetchRemoteMeta,
  fetchRemotePayload,
  upsertRemote,
  softDeleteRemote,
  type RemoteMeta,
} from "./remote";

// ── Queue / bookkeeping keys ─────────────────────────────────────────────────
const DIRTY_KEY = "app_sync_dirty"; // string[] of ids needing upsert
const TOMB_KEY = "app_sync_tombstones"; // { id, deletedAt }[] needing soft-delete
const USER_KEY = "app_last_sync_user"; // last uid we reconciled with (account-switch guard)

interface Tombstone {
  id: string;
  deletedAt: string;
}

const EMPTY_PAYLOAD: SessionPayload = { elements: [], appState: {}, files: {} };

// ── Status store (pub/sub, consumed by useSync via useSyncExternalStore) ──────
export type SyncStatus = "idle" | "syncing" | "synced" | "offline" | "error";

const statusListeners = new Set<() => void>();
let _status: SyncStatus = "idle";

function setStatus(s: SyncStatus) {
  if (s === _status) return;
  _status = s;
  statusListeners.forEach((l) => l());
}

export function subscribeSyncStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

export function getSyncStatus(): SyncStatus {
  return _status;
}

// ── Runtime wiring set by useSync ─────────────────────────────────────────────
let _userId: string | null = null;
let _onRemoteChange: (() => void) | null = null;

export function setOnRemoteChange(cb: (() => void) | null): void {
  _onRemoteChange = cb;
}

// ── Queue helpers ─────────────────────────────────────────────────────────────
function readDirty(): string[] {
  const raw = readJSON<unknown>(DIRTY_KEY);
  return Array.isArray(raw) ? (raw as string[]) : [];
}

function writeDirty(ids: string[]): void {
  try {
    writeJSON(DIRTY_KEY, ids);
  } catch {}
}

function readTombstones(): Tombstone[] {
  const raw = readJSON<unknown>(TOMB_KEY);
  return Array.isArray(raw) ? (raw as Tombstone[]) : [];
}

function writeTombstones(t: Tombstone[]): void {
  try {
    writeJSON(TOMB_KEY, t);
  } catch {}
}

export function markDirty(id: string): void {
  const dirty = readDirty();
  if (!dirty.includes(id)) writeDirty([...dirty, id]);
}

function clearDirty(id: string): void {
  const dirty = readDirty();
  if (dirty.includes(id)) writeDirty(dirty.filter((d) => d !== id));
}

export function markDeleted(id: string): void {
  // Drop any pending upsert and record a tombstone so the delete propagates.
  clearDirty(id);
  const tombs = readTombstones();
  if (!tombs.some((t) => t.id === id)) {
    writeTombstones([...tombs, { id, deletedAt: new Date().toISOString() }]);
  }
}

// ── Mapping ───────────────────────────────────────────────────────────────────
function remoteToMeta(r: RemoteMeta): SessionMeta {
  return {
    id: r.id,
    title: r.title,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    position: r.position,
  };
}

// ── Push ──────────────────────────────────────────────────────────────────────
async function pushTombstones(): Promise<void> {
  if (!_userId) return;
  for (const t of readTombstones()) {
    await softDeleteRemote(t.id, _userId, t.deletedAt);
    writeTombstones(readTombstones().filter((x) => x.id !== t.id));
  }
}

async function pushDirty(): Promise<void> {
  if (!_userId) return;
  const dirty = readDirty();
  if (dirty.length === 0) return;
  const metaById = new Map(readAllMeta().map((s) => [s.id, s]));
  for (const id of dirty) {
    const meta = metaById.get(id);
    if (!meta) {
      // Deleted locally before it could be pushed — drop it.
      clearDirty(id);
      continue;
    }
    const payload = readPayload(id) ?? EMPTY_PAYLOAD;
    await upsertRemote({
      id: meta.id,
      user_id: _userId,
      title: meta.title,
      data: payload,
      position: meta.position,
      created_at: meta.createdAt,
      updated_at: meta.updatedAt,
      deleted_at: null,
    });
    clearDirty(id);
  }
}

// ── Pull + merge (last-write-wins per sketch) ─────────────────────────────────
async function pullAndMerge(): Promise<void> {
  const remote = await fetchRemoteMeta();
  const local = readAllMeta();
  const localById = new Map(local.map((s) => [s.id, s]));
  const remoteIds = new Set<string>();
  let changed = false;

  for (const r of remote) {
    remoteIds.add(r.id);
    const l = localById.get(r.id);

    if (r.deletedAt) {
      if (l) {
        deleteSession(r.id);
        clearDirty(r.id);
        changed = true;
      }
      continue;
    }

    if (!l) {
      const payload = await fetchRemotePayload(r.id);
      applyRemoteSketch(remoteToMeta(r), payload);
      changed = true;
      continue;
    }

    const rt = Date.parse(r.updatedAt);
    const lt = Date.parse(l.updatedAt);
    if (rt > lt) {
      const payload = await fetchRemotePayload(r.id);
      applyRemoteSketch(remoteToMeta(r), payload);
      clearDirty(r.id); // remote won; discard any local dirty edit
      changed = true;
    } else if (lt > rt) {
      markDirty(r.id); // local newer → push it below
    }
  }

  // Local sketches the server has never seen (guest data / new on this device).
  for (const l of local) {
    if (!remoteIds.has(l.id)) markDirty(l.id);
  }

  if (changed) _onRemoteChange?.();
}

// ── Orchestration ─────────────────────────────────────────────────────────────
let _syncing = false;
let _pendingResync = false;

async function runFullSync(): Promise<void> {
  if (!supabase || !_userId) return;
  if (_syncing) {
    _pendingResync = true;
    return;
  }
  _syncing = true;
  setStatus("syncing");
  try {
    await pushTombstones();
    await pullAndMerge();
    await pushDirty();
    setStatus("synced");
  } catch {
    setStatus(
      typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error",
    );
  } finally {
    _syncing = false;
    if (_pendingResync) {
      _pendingResync = false;
      void runFullSync();
    }
  }
}

export function fullSync(): void {
  void runFullSync();
}

// Debounced push: batches the network round-trip after rapid local edits.
const debouncedSync = debounce(() => void runFullSync(), 1500);

export function schedulePush(): void {
  if (!_userId) return; // guest edits stay local until sign-in
  debouncedSync();
}

// Called by useSync when the authenticated user changes. Handles guest-data
// migration and the multi-account-on-one-device safety case.
export function setSyncUser(userId: string | null): void {
  const previous = _userId;
  _userId = userId;

  if (!userId) {
    // Signed out: keep local data (local-first); stop syncing.
    setStatus("idle");
    return;
  }
  if (previous === userId) return;

  const lastUser = readJSON<string>(USER_KEY);
  if (lastUser && lastUser !== userId) {
    // Account switch on this device: the local data belongs to a different
    // account. Discard it (and queues) so we don't leak it into this account,
    // then pull a fresh copy. Guest data (lastUser == null) is NOT discarded —
    // it migrates into this account via pullAndMerge's local-only path.
    clearAllSessions();
    writeDirty([]);
    writeTombstones([]);
    _onRemoteChange?.();
  }
  writeJSON(USER_KEY, userId);
  void runFullSync();
}
