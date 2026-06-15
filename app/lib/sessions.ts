import { readJSON, writeJSON, removeKey } from "./storage";

export interface SessionMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  // Manual sort order. Invariant: always equals the array index (normalized on
  // every write). Persisted so manual order can sync across devices.
  position: number;
}

export interface SessionPayload {
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

const META_KEY = "app_sessions_metadata";
const LAST_KEY = "app_last_session_id";

function dataKey(id: string) {
  return `excalidraw_data_${id}`;
}

export function readAllMeta(): SessionMeta[] {
  // Fix #2: validate shape — readJSON returns null only on missing/invalid JSON.
  // If storage holds valid JSON with the wrong shape (e.g. an object instead of
  // an array), the ?? [] fallback is skipped and downstream .map()/.filter()
  // calls crash. Check Array.isArray before trusting the parsed value.
  const raw = readJSON<unknown>(META_KEY);
  if (!Array.isArray(raw)) return [];
  // Backfill `position` for legacy data written before the field existed.
  return (raw as SessionMeta[]).map((s, i) => ({
    ...s,
    position: typeof s.position === "number" ? s.position : i,
  }));
}

export function writeAllMeta(sessions: SessionMeta[]): void {
  // Normalize positions to array index so manual order is the single source of
  // truth and stays consistent across local mutations and remote merges.
  const normalized = sessions.map((s, i) => ({ ...s, position: i }));
  writeJSON(META_KEY, normalized);
}

export function createSession(title: string): SessionMeta {
  const now = new Date().toISOString();
  const session: SessionMeta = {
    id: crypto.randomUUID(),
    title,
    createdAt: now,
    updatedAt: now,
    position: 0, // prepended; writeAllMeta normalizes positions to index
  };
  const all = readAllMeta();
  writeAllMeta([session, ...all]);
  return session;
}

export function renameSession(id: string, title: string): void {
  // Bump updatedAt so the rename wins last-write-wins on the next cloud pull.
  const now = new Date().toISOString();
  writeAllMeta(
    readAllMeta().map((s) =>
      s.id === id ? { ...s, title, updatedAt: now } : s,
    ),
  );
}

export function deleteSession(id: string): void {
  writeAllMeta(readAllMeta().filter((s) => s.id !== id));
  removeKey(dataKey(id));
}

// Remove all sessions, payloads, and the last-active pointer. Used by the sync
// engine when a different account signs in on this device (account switch).
export function clearAllSessions(): void {
  const all = readAllMeta();
  for (const s of all) removeKey(dataKey(s.id));
  removeKey(META_KEY);
  removeKey(LAST_KEY);
}

export function bumpUpdatedAt(id: string): void {
  const now = new Date().toISOString();
  writeAllMeta(
    readAllMeta().map((s) => (s.id === id ? { ...s, updatedAt: now } : s)),
  );
}

// Apply a sketch pulled from the cloud into local storage (insert or update),
// then re-sort by position so manual order survives the merge. Used by the sync
// engine; payload is null when only metadata changed.
export function applyRemoteSketch(
  meta: SessionMeta,
  payload: SessionPayload | null,
): void {
  const all = readAllMeta();
  const idx = all.findIndex((s) => s.id === meta.id);
  if (idx === -1) all.push(meta);
  else all[idx] = meta;
  all.sort((a, b) => a.position - b.position);
  writeAllMeta(all);
  if (payload) writePayload(meta.id, payload);
}

export function readPayload(id: string): SessionPayload | null {
  return readJSON<SessionPayload>(dataKey(id));
}

export function writePayload(id: string, payload: SessionPayload): void {
  writeJSON(dataKey(id), payload);
}

export function readLastSessionId(): string | null {
  return readJSON<string>(LAST_KEY);
}

export function writeLastSessionId(id: string): void {
  writeJSON(LAST_KEY, id);
}

export function reorderSessions(
  sessions: SessionMeta[],
  fromIndex: number,
  toIndex: number,
): SessionMeta[] {
  const result = [...sessions];
  const [item] = result.splice(fromIndex, 1);
  const adjusted = toIndex > fromIndex ? toIndex - 1 : toIndex;
  result.splice(adjusted, 0, item);
  return result;
}
