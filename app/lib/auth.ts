import { supabase, isSupabaseConfigured, appRedirectUrl } from "./supabase";

export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
}

// "loading" until the first auth event resolves; "anon" when configured but
// signed out; "authed" when signed in; "disabled" when Supabase isn't configured.
export type AuthStatus = "disabled" | "loading" | "anon" | "authed";

export interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
}

const listeners = new Set<() => void>();
let _state: AuthState = {
  status: isSupabaseConfigured ? "loading" : "disabled",
  user: null,
};
let _initialized = false;

function notify() {
  listeners.forEach((l) => l());
}

function setState(next: AuthState) {
  // Skip redundant updates so useSyncExternalStore doesn't re-render needlessly.
  if (
    next.status === _state.status &&
    next.user?.id === _state.user?.id &&
    next.user?.avatarUrl === _state.user?.avatarUrl
  ) {
    return;
  }
  _state = next;
  notify();
}

function toUser(
  raw: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | null,
): AuthUser | null {
  if (!raw) return null;
  const meta = raw.user_metadata ?? {};
  return {
    id: raw.id,
    email: raw.email ?? null,
    name:
      (meta.full_name as string) ??
      (meta.name as string) ??
      (raw.email ? raw.email.split("@")[0] : null),
    avatarUrl: (meta.avatar_url as string) ?? (meta.picture as string) ?? null,
  };
}

function ensureInit() {
  if (_initialized) return;
  _initialized = true;
  if (!supabase) return;

  // Resolve the current session once on first use, then stay live via
  // onAuthStateChange (covers OAuth redirect completion, refresh, sign-out).
  supabase.auth.getSession().then(({ data }) => {
    const user = toUser(data.session?.user ?? null);
    setState({ status: user ? "authed" : "anon", user });
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    const user = toUser(session?.user ?? null);
    setState({ status: user ? "authed" : "anon", user });
  });
}

export function subscribeAuth(listener: () => void): () => void {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuthState(): AuthState {
  ensureInit();
  return _state;
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: appRedirectUrl() },
  });
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
