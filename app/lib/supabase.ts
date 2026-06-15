import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Env vars are inlined at build time (NEXT_PUBLIC_*). On GitHub Pages there is
// no server, so the anon key is public — Row Level Security is the actual
// security boundary. See SETUP_SUPABASE.md.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// When either var is missing the app runs fully local — sign-in UI is hidden and
// the sync engine no-ops. This keeps the original local-only product working.
export const isSupabaseConfigured = Boolean(url && anon);

// `basePath` from next.config.ts. The OAuth redirect must land back on the app's
// real path (GitHub Pages serves the app under `/sketches`).
export const BASE_PATH = "/sketches";

// Singleton. `null` when unconfigured so callers can guard on it.
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anon!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // PKCE works on static hosts: the provider returns `?code=...` to the
        // redirect URL and supabase-js exchanges it client-side.
        flowType: "pkce",
      },
    })
  : null;

// Full app URL used as the OAuth redirect target. Computed at runtime so it works
// for both localhost dev and the deployed GitHub Pages origin.
export function appRedirectUrl(): string {
  if (typeof window === "undefined") return BASE_PATH;
  return `${window.location.origin}${BASE_PATH}/`;
}
