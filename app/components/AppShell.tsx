"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useSessions } from "@/app/hooks/useSessions";
import { useTheme } from "@/app/hooks/useTheme";
import { useSync } from "@/app/hooks/useSync";
import { readPayload } from "@/app/lib/sessions";
import Sidebar from "./Sidebar";

const ExcalidrawCanvas = dynamic(() => import("./ExcalidrawCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex-1 bg-white dark:bg-zinc-900 flex items-center justify-center">
      <span className="text-sm text-zinc-400">Loading canvas…</span>
    </div>
  ),
});

export default function AppShell() {
  const {
    sessions,
    activeId,
    isQuotaExceeded,
    setActiveId,
    addSession,
    removeSession,
    rename,
    save,
    reorder,
  } = useSessions();

  const { resolved } = useTheme();

  // Owns sync orchestration (listeners, polling, identity). Called once here so
  // child components can read sync status without duplicating side effects.
  useSync();

  const initialData = useMemo(
    () => (activeId ? readPayload(activeId) : null),
    [activeId],
  );

  return (
    <div className="flex h-screen overflow-hidden bg-white dark:bg-zinc-900">
      <Sidebar
        sessions={sessions}
        activeId={activeId}
        isQuotaExceeded={isQuotaExceeded}
        onSelect={setActiveId}
        onAdd={addSession}
        onRemove={removeSession}
        onRename={rename}
        onReorder={reorder}
      />

      <main className="flex-1 overflow-hidden min-w-0">
        {activeId ? (
          <ExcalidrawCanvas
            key={activeId}
            sessionId={activeId}
            initialData={initialData}
            theme={resolved}
            onSave={(payload) => save(activeId, payload)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-sm text-zinc-400">
              Create a sketch to get started.
            </span>
          </div>
        )}
      </main>
    </div>
  );
}
