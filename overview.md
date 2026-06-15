# Sketches — Project Overview

A multi-session local Excalidraw workspace built on Next.js 16 + React 19. Drawing data lives in the browser's `localStorage` (local-first); no telemetry.

**Optional cloud sync** (added later): users can sign in with Google to sync sketches across devices via Supabase. Auth + data access are 100% client-side (the app is a static export with no server): Supabase Auth (Google OAuth/PKCE) + Postgres Row Level Security. The app stays fully functional with no account and works offline. Setup: `SETUP_SUPABASE.md`. Architecture: `lib/supabase.ts`, `lib/auth.ts`, `lib/remote.ts`, `lib/sync.ts`, `hooks/useAuth.ts`, `hooks/useSync.ts`, `components/AuthControl.tsx`.

The original product brief is in [`spec.md`](./spec.md). This document records what's actually shipped, how it's wired together, and where each design choice came from.

---

## Product

### Problem

The hosted free version of Excalidraw is a single global canvas — switching contexts means erasing what's there or copying it elsewhere. This app gives the same drawing experience but lets the user keep an arbitrary number of named, parallel sessions on a single device, switching between them in one click.

### User-facing features

**Session management**
- Sidebar lists all saved sketches as cards (title + relative-time stamp).
- "+ New sketch" creates a fresh empty session and switches to it.
- Per-card action menu (`⋯`) for: Rename, Export as `.excalidraw`/PNG/SVG, Delete (with confirm).
- Inline rename: click Rename → edit title in place → Enter to commit, Esc to cancel.
- First run auto-creates an "Untitled" session so the canvas is never empty on a fresh install.
- Last-active session is restored on reload.
- Deleting the active session falls back to the next available one (or auto-creates "Untitled" if the list is empty).

**Canvas**
- Drawing changes auto-save to `localStorage` after a 400 ms idle debounce — no save button.
- Switching sessions cleanly resets the canvas via React `key`-driven remount; previous session's state is never bled across.
- Embedded image files (Excalidraw's binary file map) persist alongside the elements.
- Theme passed through to Excalidraw so its chrome matches the page.

**Exports** (per-session, from the action menu)
- `.excalidraw` JSON — round-trips to excalidraw.com.
- PNG — raster export.
- SVG — vector export.

**Sorting & ordering**
- Three sort modes selectable from the sidebar: **Manual**, **Recent**, **Name**.
  - **Manual** (default) preserves the user's chosen order. Drawing on a sketch does *not* re-shuffle the list.
  - **Recent** sorts by `updatedAt` desc.
  - **Name** sorts case-insensitive A→Z.
- In Manual mode, sessions can be **drag-and-dropped** to reorder. A thin indigo drop indicator shows where the dragged card will land. Drag is disabled in Recent/Name modes — the affordance disappears.
- Sort choice persists across reloads.

**Theme**
- Three-way toggle: Light / System / Dark.
- "System" follows `prefers-color-scheme` and live-updates if the OS theme changes.
- An inline script runs before React hydrates so users with a saved dark preference don't see a light-mode flash on reload.

**Sidebar collapse**
- Collapse the sidebar to a 48 px rail showing only the brand mark, an expand chevron, and a quick "+" shortcut.
- Collapsed/expanded state persists across reloads.

**Storage safety**
- Writes are wrapped against `QuotaExceededError`. When the browser's localStorage cap is hit, a non-blocking amber banner appears in the sidebar prompting the user to export and delete older sketches. The canvas keeps working.

---

## Engineering

### Stack

| | Version | Notes |
| --- | --- | --- |
| Next.js | 16.2.6 | App Router; Turbopack build |
| React | 19.2.4 | `useSyncExternalStore`-heavy patterns |
| TypeScript | ^5 | strict mode |
| Tailwind CSS | v4 (`@tailwindcss/postcss`) | CSS-only config, no `tailwind.config.js` |
| ESLint | 9 (flat config) | `eslint-config-next` |
| `@excalidraw/excalidraw` | 0.18.1 | named export `Excalidraw`, browser-only |

`better-auth` and `zod` are present in `package.json` but unused — left in place because removing them was out of scope.

### Architectural decisions

**Excalidraw is browser-only.** It accesses `window` at module-evaluation time, so it can never appear in the server bundle. Two layers protect against this:
1. `app/components/ExcalidrawCanvas.tsx` is a `"use client"` wrapper that statically imports `Excalidraw` and `@excalidraw/excalidraw/index.css`. This wrapper is loaded from `AppShell.tsx` via `dynamic(() => import('./ExcalidrawCanvas'), { ssr: false })`.
2. `app/lib/export.ts` uses **dynamic** `await import("@excalidraw/excalidraw")` inside each export function rather than a top-level static import. (An earlier version had the static import — it broke SSR with `ReferenceError: window is not defined` because `AppShell.tsx` imports `export.ts` statically. Lazy-importing inside the functions keeps the server bundle clean and only pays the cost when the user clicks Export.)

This is the pattern the official Excalidraw Next.js integration page recommends.

**Session switching uses `key={sessionId}`** on `<Excalidraw />`. Forces a clean remount, no `updateScene` race, no manual ref juggling.

**Auto-save is debounced at 400 ms.** Excalidraw's `onChange` fires on every pointer move; un-debounced writes would hammer localStorage and stutter the canvas. Only a slim subset of `appState` is persisted (`viewBackgroundColor`, `gridSize`, theme, current-tool styles, zoom/scroll) — the full `appState` contains transient cursor/pointer fields that aren't worth saving.

**Tailwind v4 dark mode is class-based.** A `@custom-variant dark (&:where(.dark, .dark *));` rule in `globals.css` makes `dark:` variants key off a `.dark` class on `<html>` instead of `prefers-color-scheme`. The class is set by an inline script in `layout.tsx` (FOUC prevention) and kept in sync by `useTheme`.

**Browser-state stores follow a uniform pattern.** Theme, sidebar-collapsed, and sort mode each have:
- A small module in `lib/` with `read*`, `set*`, `subscribe*` helpers (a tiny in-memory pub/sub plus localStorage).
- A hook in `hooks/` that wraps them with `useSyncExternalStore` and supplies a server-snapshot for SSR.

This avoids the "set state synchronously inside `useEffect`" lint error in React 19 (`react-hooks/set-state-in-effect`) and gives clean cross-component reactivity without a context provider tree.

**Drag-and-drop is native HTML5.** No `dnd-kit` or `react-beautiful-dnd`. Drag state (`draggingId`, `dropTarget`) lives in `Sidebar.tsx`; cards expose `onDragStart` / `onDragOver` / `onDragLeave` / `onDrop` / `onDragEnd` props. Drop position is computed from `e.clientY` against the target card's bounding rect. Reorder logic uses the standard `splice`-with-adjustment in `lib/sessions.ts → reorderSessions`.

### Project structure

```
app/
  layout.tsx            Root layout. Inline FOUC script for theme.
  page.tsx              Renders <AppShell />.
  globals.css           Tailwind v4 + class-based dark variant.
  components/
    AppShell.tsx        Top-level client component. Owns shared state, dynamically imports the canvas.
    Sidebar.tsx         Expanded layout AND collapsed rail. Owns drag state. Computes display order from sortMode.
    SessionCard.tsx     One row. Inline rename, action menu, DnD props, drop indicator.
    ExcalidrawCanvas.tsx "use client" wrapper around <Excalidraw>. Debounced save, key-based remount.
    ThemeToggle.tsx     Light / System / Dark segmented control.
    SortControl.tsx     Manual / Recent / Name segmented control.
  hooks/
    useSessions.ts      Sessions array, activeId, CRUD, reorder, bumpUpdatedAt. First-run bootstrapping.
    useTheme.ts         preference + resolved + setPreference. Keeps <html>.dark in sync.
    useSidebarCollapsed.ts  collapsed + setCollapsed + toggle.
    useSortMode.ts      mode + setMode.
  lib/
    storage.ts          Typed JSON read/write; QuotaError translation.
    sessions.ts         Session metadata CRUD + per-session payload I/O + reorder.
    export.ts           JSON/PNG/SVG download helpers (dynamic-import Excalidraw inside).
    debounce.ts         Tiny debounce with flush()/cancel().
    theme.ts            Theme preference store.
    sort.ts             Sort mode store.
```

### Data model (localStorage)

| Key | Type | Purpose |
| --- | --- | --- |
| `app_sessions_metadata` | `Array<{ id, title, createdAt, updatedAt }>` | Sidebar index. Array order = manual sort order. |
| `excalidraw_data_{id}` | `{ elements, appState, files }` | Per-session canvas payload. |
| `app_last_session_id` | `string \| null` | Restores active session on reload. |
| `app_theme` | `"light" \| "dark" \| "system"` | Theme preference. |
| `app_sidebar_collapsed` | `"0" \| "1"` | Sidebar state. |
| `app_sort_mode` | `"manual" \| "updated" \| "name"` | Sort selector. |

Storing the full appState would inflate writes by ~10× without the user ever noticing the extra fidelity, so the persisted shape only includes the fields that actually need to survive a reload.

### Commands

```bash
npm run dev      # next dev (Turbopack)
npm run build    # next build
npm run start    # serve the production build
npm run lint     # eslint flat config
npx tsc --noEmit # type-check standalone
```

No test runner is configured.

### Known constraints

- The production build fetches Geist via `next/font/google`. In sandboxed/offline environments the build fails until the fonts are reachable; dev mode caches them after first fetch.
- React 19 + Excalidraw 0.18.x has known peer-dep noise; if `npm install` complains, `--legacy-peer-deps` clears it without changing runtime behavior.
- The collapsed-sidebar state has no FOUC-prevention script (only the theme does). Users who reload with the sidebar collapsed see it briefly expanded for ~1 frame before snapping closed. Acceptable given the cost.

---

## Sources

### Project documents

- [`spec.md`](./spec.md) — original product brief: scope, schema, phasing.
- [`AGENTS.md`](./AGENTS.md) / [`CLAUDE.md`](./CLAUDE.md) — repo-level instructions; the AGENTS file flags that this Next.js version diverges from training data and points the agent to local docs.

### Next.js 16 (read from `node_modules/next/dist/docs/`)

- `01-app/01-getting-started/05-server-and-client-components.md` — `"use client"` semantics in v16.
- `01-app/02-guides/lazy-loading.md` — `dynamic()` + `ssr: false` rule (must live in a client component, else build error).
- `01-app/02-guides/single-page-applications.md` — pattern for browser-only libraries via `dynamic`.
- `01-app/02-guides/instant-navigation.md` — `unstable_instant` (referenced; not used here, this is a single-route SPA).
- `01-app/03-api-reference/.../page.md` and `layout.md` — `params` / `searchParams` are Promises in v16 (not relevant to this fully-client app, but worth knowing).

### Excalidraw

- [Integration guide](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/integration) — Next.js wrapper pattern, CSS import, `ssr: false`.
- [Props reference](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/api/props) — `initialData`, `onChange(elements, appState, files)`, `theme`, `excalidrawAPI`.
- [`excalidrawAPI`](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/api/props/excalidraw-api) — `updateScene`, `resetScene` (referenced; we currently rely on `key`-based remount instead).
- [Utils](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/api/utils) — `serializeAsJSON`, `loadFromBlob`. Note: the docs page shows `serializeAsJSON({ elements, appState })` (object form) but the actual `.d.ts` signature is positional: `(elements, appState, files, "local" | "database")`. The build uses the positional form.
- Type definitions in `node_modules/@excalidraw/excalidraw/dist/types/excalidraw/` — used as the source of truth when the published docs disagreed.

### Tailwind CSS v4

- `@custom-variant` directive — used to redefine the `dark:` variant as class-based instead of media-query-based, since v4 has no `tailwind.config.js darkMode: 'class'` option.

### React 19

- `useSyncExternalStore` — used everywhere a piece of state lives partly in `localStorage` or `window.matchMedia`. Avoids `react-hooks/set-state-in-effect` lint errors and handles SSR snapshots cleanly.

### Web platform

- HTML5 [Drag and Drop API](https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API) — native, dependency-free reordering.
- `Intl.RelativeTimeFormat` — "2 hours ago" / "yesterday" / etc. on session cards.
- `URL.createObjectURL` + anchor download — file export trigger.
- `XMLSerializer` — turning the SVG node returned by `exportToSvg` into a downloadable string.
