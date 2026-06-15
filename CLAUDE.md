# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev      # start dev server (Next.js)
npm run build    # production build
npm run start    # serve production build
npm run lint     # run ESLint (flat config, eslint.config.mjs)
```

No test script is configured yet.

## Stack

- **Next.js 16.2.6** with App Router (`/app` directory)
- **React 19.2.4**, TypeScript 5, Tailwind CSS v4
- Path alias: `@/*` maps to the project root
- Tailwind is configured via `@tailwindcss/postcss` plugin (not the legacy `tailwind.config.*` approach)

## What this app does

A multi-session local Excalidraw whiteboard app. Users can create, rename, delete, and switch between multiple drawing sessions; all data is persisted in `localStorage`. See `spec.md` for the full product spec.

**Optional cloud sync:** users can sign in with Google to sync sketches across devices via Supabase. The app is **local-first** — it works fully offline/local with no account; signing in adds background sync (last-write-wins per sketch). Because the app is a **static export** (no server), auth and data access are 100% client-side: `@supabase/supabase-js` for Google OAuth (PKCE, session in `localStorage`) and Postgres **Row Level Security** for per-user isolation. Sync is disabled gracefully when the `NEXT_PUBLIC_SUPABASE_*` env vars are absent. See `SETUP_SUPABASE.md`.

## Architecture

```
/app
  layout.tsx    — root layout, Geist font, global metadata
  page.tsx      — home/dashboard
  globals.css   — Tailwind v4 import + CSS custom properties for theme
```

State management: no Context/Zustand. Each piece of cross-component state is a
small `lib/*.ts` module (in-memory pub/sub + `localStorage`) wrapped by a
`hooks/use*.ts` hook using `useSyncExternalStore`. This applies to sessions,
theme, sort mode, sidebar-collapsed, **auth** (`lib/auth.ts` + `useAuth`), and
**sync status** (`lib/sync.ts` + `useSync`).

## Auth & cloud sync layer

```
lib/supabase.ts   Singleton client (null when env unset → isSupabaseConfigured=false).
lib/auth.ts       Auth pub/sub store; signInWithGoogle/signOut; onAuthStateChange.
lib/remote.ts     Supabase CRUD on the `sketches` table (snake_case ↔ SessionMeta/Payload).
lib/sync.ts       Sync engine: dirty/tombstone queues, pull+merge (LWW), push, account-switch guard.
hooks/useAuth.ts  Reactive auth state.
hooks/useSync.ts  Orchestration (call ONCE in AppShell) + useSyncStatus() reader.
components/AuthControl.tsx  Sidebar sign-in / account / sync-status UI.
```

Flow: local mutation → write `localStorage` (instant) → `sync.markDirty`/`markDeleted`
+ `schedulePush` (debounced) → engine pushes to Supabase. On sign-in / reconnect /
focus / 30s poll, `pullAndMerge` reconciles by `updated_at` and calls
`refreshFromStorage` (exported from `useSessions`) to refresh the UI.

## localStorage schema

Two key patterns:

| Key | Content |
|-----|---------|
| `app_sessions_metadata` | `Array<{id, title, createdAt, updatedAt, position}>` — populates sidebar without loading canvas data (`position` = manual order, normalized to array index) |
| `excalidraw_data_{uuid}` | `{elements, appState, files}` — per-session canvas data |
| `app_sync_dirty` | `string[]` — sketch ids pending upload to Supabase |
| `app_sync_tombstones` | `Array<{id, deletedAt}>` — deletions pending propagation |
| `app_last_sync_user` | `string` — last reconciled user id (account-switch guard) |

Supabase mirror: a single `sketches` table (`id, user_id, title, data jsonb,
position, created_at, updated_at, deleted_at`) with RLS keyed on `auth.uid()`.
Sidebar loads metadata columns only; `data` is fetched lazily per sketch.

## Excalidraw integration rules

The `@excalidraw/excalidraw` package requires client-side rendering only:

- Any component that renders `<Excalidraw />` must be in a file with `"use client"` at the top
- Import it via `next/dynamic` with `{ ssr: false }`
- To switch sessions without stale state, remount the component by keying it on the active session ID (`<ExcalidrawWrapper key={activeSessionId} />`)
- Debounce the `onChange` handler before writing to `localStorage` to avoid performance issues
