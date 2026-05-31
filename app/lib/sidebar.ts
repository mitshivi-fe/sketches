const KEY = "app_sidebar_collapsed";
const listeners = new Set<() => void>();
let _collapsed: boolean | null = null;

function ensureInit() {
  if (_collapsed !== null) return;
  try {
    _collapsed = localStorage.getItem(KEY) === "1";
  } catch {
    _collapsed = false;
  }
}

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeSidebar(listener: () => void): () => void {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSidebarCollapsed(): boolean {
  ensureInit();
  return _collapsed!;
}

export function setSidebarCollapsed(v: boolean): void {
  _collapsed = v;
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
  notify();
}
