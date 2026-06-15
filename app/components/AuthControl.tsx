"use client";

import { useState } from "react";
import { useAuth } from "@/app/hooks/useAuth";
import { useSyncStatus } from "@/app/hooks/useSync";
import type { SyncStatus } from "@/app/lib/sync";

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}

const STATUS_META: Record<
  SyncStatus,
  { color: string; label: string; pulse?: boolean }
> = {
  idle: { color: "bg-zinc-300 dark:bg-zinc-600", label: "Not syncing" },
  syncing: { color: "bg-blue-500", label: "Syncing…", pulse: true },
  synced: { color: "bg-emerald-500", label: "Synced" },
  offline: { color: "bg-amber-500", label: "Offline — will sync later" },
  error: { color: "bg-red-500", label: "Sync error — retrying" },
};

function SyncDot({ status }: { status: SyncStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      title={m.label}
      aria-label={m.label}
      className={`inline-block w-2 h-2 rounded-full ${m.color} ${
        m.pulse ? "animate-pulse" : ""
      }`}
    />
  );
}

export default function AuthControl({ compact = false }: { compact?: boolean }) {
  const { status, user, isConfigured, signIn, signOut } = useAuth();
  const syncStatus = useSyncStatus();
  const [busy, setBusy] = useState(false);

  // Sync is unavailable when Supabase env vars aren't set — render nothing so
  // the app stays purely local.
  if (!isConfigured) return null;

  const handleSignIn = async () => {
    setBusy(true);
    try {
      await signIn();
    } finally {
      setBusy(false);
    }
  };

  // ── Collapsed rail ─────────────────────────────────────────────────────────
  if (compact) {
    if (status === "authed" && user) {
      return (
        <button
          onClick={() => signOut()}
          title={`${user.email ?? user.name ?? "Account"} — ${STATUS_META[syncStatus].label}. Click to sign out.`}
          aria-label="Sign out"
          className="relative w-8 h-8 rounded-full overflow-hidden ring-1 ring-zinc-300 dark:ring-zinc-700"
        >
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
              {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute -bottom-0.5 -right-0.5">
            <SyncDot status={syncStatus} />
          </span>
        </button>
      );
    }
    if (status === "anon") {
      return (
        <button
          onClick={handleSignIn}
          disabled={busy}
          title="Sign in with Google"
          aria-label="Sign in with Google"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
        >
          <GoogleIcon />
        </button>
      );
    }
    return null; // loading
  }

  // ── Expanded sidebar ───────────────────────────────────────────────────────
  if (status === "loading") {
    return <div className="h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />;
  }

  if (status === "authed" && user) {
    return (
      <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 bg-zinc-100 dark:bg-zinc-900">
        <span className="relative shrink-0">
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatarUrl}
              alt=""
              className="w-7 h-7 rounded-full object-cover ring-1 ring-zinc-300 dark:ring-zinc-700"
            />
          ) : (
            <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
              {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 ring-2 ring-zinc-100 dark:ring-zinc-900 rounded-full">
            <SyncDot status={syncStatus} />
          </span>
        </span>
        <span className="flex-1 min-w-0">
          <span className="block truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
            {user.name ?? user.email}
          </span>
          <span className="block truncate text-[10px] text-zinc-400">
            {STATUS_META[syncStatus].label}
          </span>
        </span>
        <button
          onClick={() => signOut()}
          title="Sign out"
          aria-label="Sign out"
          className="shrink-0 text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors px-1"
        >
          Sign out
        </button>
      </div>
    );
  }

  // anon
  return (
    <button
      onClick={handleSignIn}
      disabled={busy}
      className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
    >
      <GoogleIcon />
      {busy ? "Redirecting…" : "Sign in with Google"}
    </button>
  );
}
