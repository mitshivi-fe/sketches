export type ThemePreference = "light" | "dark" | "system";

const KEY = "app_theme";
const listeners = new Set<() => void>();
let _preference: ThemePreference | null = null;
let _mqCleanup: (() => void) | null = null;

function readStored(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {}
  return "system";
}

function notify() {
  listeners.forEach((l) => l());
}

function syncMqListener() {
  if (_mqCleanup) { _mqCleanup(); _mqCleanup = null; }
  if (typeof window === "undefined" || _preference !== "system") return;
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => notify();
  mq.addEventListener("change", handler);
  _mqCleanup = () => mq.removeEventListener("change", handler);
}

function ensureInit() {
  if (_preference !== null) return;
  _preference = readStored();
  syncMqListener();
}

export function subscribeTheme(listener: () => void): () => void {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getThemePreference(): ThemePreference {
  ensureInit();
  return _preference!;
}

export function setThemePreference(pref: ThemePreference): void {
  _preference = pref;
  try { localStorage.setItem(KEY, pref); } catch {}
  syncMqListener();
  notify();
}

export function resolveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "light") return "light";
  if (pref === "dark") return "dark";
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
