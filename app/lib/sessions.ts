import { readJSON, writeJSON, removeKey } from "./storage";

export interface SessionMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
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
  return Array.isArray(raw) ? (raw as SessionMeta[]) : [];
}

export function writeAllMeta(sessions: SessionMeta[]): void {
  writeJSON(META_KEY, sessions);
}

export function createSession(title: string): SessionMeta {
  const now = new Date().toISOString();
  const session: SessionMeta = {
    id: crypto.randomUUID(),
    title,
    createdAt: now,
    updatedAt: now,
  };
  const all = readAllMeta();
  writeAllMeta([session, ...all]);
  return session;
}

export function renameSession(id: string, title: string): void {
  writeAllMeta(readAllMeta().map((s) => (s.id === id ? { ...s, title } : s)));
}

export function deleteSession(id: string): void {
  writeAllMeta(readAllMeta().filter((s) => s.id !== id));
  removeKey(dataKey(id));
}

export function bumpUpdatedAt(id: string): void {
  const now = new Date().toISOString();
  writeAllMeta(
    readAllMeta().map((s) => (s.id === id ? { ...s, updatedAt: now } : s)),
  );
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
