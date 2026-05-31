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

## Architecture

```
/app
  layout.tsx    — root layout, Geist font, global metadata
  page.tsx      — home/dashboard
  globals.css   — Tailwind v4 import + CSS custom properties for theme
```

State management: React Context API or Zustand (not yet installed) for the active session and session list.

## localStorage schema

Two key patterns:

| Key | Content |
|-----|---------|
| `app_sessions_metadata` | `Array<{id, title, createdAt, updatedAt}>` — populates sidebar without loading canvas data |
| `excalidraw_data_{uuid}` | `{elements, appState, files}` — per-session canvas data |

## Excalidraw integration rules

The `@excalidraw/excalidraw` package requires client-side rendering only:

- Any component that renders `<Excalidraw />` must be in a file with `"use client"` at the top
- Import it via `next/dynamic` with `{ ssr: false }`
- To switch sessions without stale state, remount the component by keying it on the active session ID (`<ExcalidrawWrapper key={activeSessionId} />`)
- Debounce the `onChange` handler before writing to `localStorage` to avoid performance issues
