export type SortMode = "manual" | "updated" | "name";

const KEY = "app_sort_mode";
const listeners = new Set<() => void>();
let _mode: SortMode | null = null;

function ensureInit() {
  if (_mode !== null) return;
  try {
    const v = localStorage.getItem(KEY);
    if (v === "manual" || v === "updated" || v === "name") {
      _mode = v;
      return;
    }
  } catch {}
  _mode = "manual";
}

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeSort(listener: () => void): () => void {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSortMode(): SortMode {
  ensureInit();
  return _mode!;
}

export function setSortMode(mode: SortMode): void {
  _mode = mode;
  try { localStorage.setItem(KEY, mode); } catch {}
  notify();
}
