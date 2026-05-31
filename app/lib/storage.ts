export class QuotaError extends Error {
  constructor() {
    super("localStorage quota exceeded");
    this.name = "QuotaError";
  }
}

export function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (
      e instanceof DOMException &&
      (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED")
    ) {
      throw new QuotaError();
    }
    throw e;
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {}
}
