"use client";

import { useState, useRef, useCallback } from "react";
import { useSortMode } from "@/app/hooks/useSortMode";
import { useSidebarCollapsed } from "@/app/hooks/useSidebarCollapsed";
import SessionCard from "./SessionCard";
import ThemeToggle from "./ThemeToggle";
import SortControl from "./SortControl";
import AuthControl from "./AuthControl";
import type { SessionMeta } from "@/app/lib/sessions";

function sortSessions(sessions: SessionMeta[], mode: string): SessionMeta[] {
  if (mode === "updated") {
    return [...sessions].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }
  if (mode === "name") {
    return [...sessions].sort((a, b) =>
      a.title.toLowerCase().localeCompare(b.title.toLowerCase()),
    );
  }
  return sessions;
}

interface Props {
  sessions: SessionMeta[];
  activeId: string | null;
  isQuotaExceeded: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onReorder: (from: number, to: number) => void;
}

export default function Sidebar({
  sessions,
  activeId,
  isQuotaExceeded,
  onSelect,
  onAdd,
  onRemove,
  onRename,
  onReorder,
}: Props) {
  const { mode } = useSortMode();
  const { collapsed, toggle } = useSidebarCollapsed();

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  // Fix #4: keep a ref in sync with dropTarget state so handleDrop always
  // reads the latest value even if React hasn't committed the re-render
  // triggered by the preceding onDragOver before the drop event fires.
  const dropTargetRef = useRef<number | null>(null);

  const sorted = sortSessions(sessions, mode);
  const canDrag = mode === "manual";

  const getDropPosition = useCallback(
    (e: React.DragEvent, cardIndex: number): number => {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      return e.clientY < midY ? cardIndex : cardIndex + 1;
    },
    [],
  );

  const handleDragStart = useCallback(
    (e: React.DragEvent, id: string) => {
      setDraggingId(id);
      e.dataTransfer.effectAllowed = "move";
    },
    [],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent, index: number) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const pos = getDropPosition(e, index);
      dropTargetRef.current = pos;
      setDropTarget(pos);
    },
    [getDropPosition],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      // Read from ref — guaranteed current even if the state update from the
      // preceding onDragOver hasn't been committed by React yet (Fix #4).
      const target = dropTargetRef.current;
      if (draggingId === null || target === null) return;
      const fromIndex = sorted.findIndex((s) => s.id === draggingId);
      if (fromIndex === -1) return;
      if (fromIndex !== target && fromIndex + 1 !== target) {
        onReorder(fromIndex, target);
      }
      dropTargetRef.current = null;
      setDraggingId(null);
      setDropTarget(null);
    },
    [draggingId, sorted, onReorder],
  );

  const handleDragEnd = useCallback(() => {
    dropTargetRef.current = null;
    setDraggingId(null);
    setDropTarget(null);
  }, []);

  // ── Collapsed rail ───────────────────────────────────────────────────────
  if (collapsed) {
    return (
      <aside className="flex flex-col items-center w-12 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 py-3 gap-3">
        <button
          onClick={toggle}
          aria-label="Expand sidebar"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
        >
          ›
        </button>
        <button
          onClick={onAdd}
          aria-label="New sketch"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors text-lg"
        >
          +
        </button>
        <div className="mt-auto">
          <AuthControl compact />
        </div>
      </aside>
    );
  }

  // ── Expanded sidebar ─────────────────────────────────────────────────────
  return (
    <aside className="flex flex-col w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 tracking-tight">
          Sketches
        </span>
        <button
          onClick={toggle}
          aria-label="Collapse sidebar"
          className="w-6 h-6 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
        >
          ‹
        </button>
      </div>

      {/* Quota banner */}
      {isQuotaExceeded && (
        <div className="mx-3 mt-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          Storage full. Export and delete older sketches to free up space.
        </div>
      )}

      {/* Sort control */}
      <div className="px-3 pt-3">
        <SortControl />
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto py-1 min-h-0">
        {sorted.map((session, index) => {
          const isBeingDragged = session.id === draggingId;
          const indicator =
            dropTarget === index
              ? "top"
              : dropTarget === index + 1
                ? "bottom"
                : null;

          return (
            <SessionCard
              key={session.id}
              session={session}
              isActive={session.id === activeId}
              isDraggable={canDrag}
              isDragging={isBeingDragged}
              dropIndicator={canDrag ? indicator : null}
              onSelect={() => onSelect(session.id)}
              onRename={(title) => onRename(session.id, title)}
              onDelete={() => onRemove(session.id)}
              onDragStart={(e) => handleDragStart(e, session.id)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragLeave={() => {}}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
            />
          );
        })}

        {/* Drop zone at the end of the list */}
        {canDrag && draggingId && (
          <div
            className="h-8 mx-2"
            onDragOver={(e) => {
              e.preventDefault();
              dropTargetRef.current = sorted.length;
              setDropTarget(sorted.length);
            }}
            onDrop={handleDrop}
          />
        )}
      </div>

      {/* New sketch button */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
        <button
          onClick={onAdd}
          className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors"
        >
          <span className="text-base leading-none">+</span>
          New sketch
        </button>

        <ThemeToggle />

        <AuthControl />
      </div>
    </aside>
  );
}
