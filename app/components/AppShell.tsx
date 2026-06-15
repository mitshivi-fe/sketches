"use client";

import { useMemo, useEffect, useRef } from "react";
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

  // Handle URL-based shared room parameter on load
  const initializedRoomRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get("room");
    if (!roomId) return;

    // Validate that roomId is a valid UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(roomId)) return;

    if (initializedRoomRef.current === roomId) return;
    initializedRoomRef.current = roomId;

    const exists = sessions.some((s) => s.id === roomId);
    if (exists) {
      if (activeId !== roomId) {
        setActiveId(roomId);
      }
      return;
    }

    const initializeRoom = async () => {
      let meta = null;
      let payload = null;

      // Try to fetch from Supabase if configured
      const { isSupabaseConfigured } = await import("@/app/lib/supabase");
      if (isSupabaseConfigured) {
        try {
          const { fetchRemoteMeta, fetchRemotePayload } = await import("@/app/lib/remote");
          const remoteMetas = await fetchRemoteMeta();
          const found = remoteMetas.find((r) => r.id === roomId);
          if (found) {
            meta = {
              id: found.id,
              title: found.title,
              createdAt: found.createdAt,
              updatedAt: found.updatedAt,
              position: found.position,
            };
            payload = await fetchRemotePayload(roomId);
          }
        } catch (err) {
          console.error("Failed to fetch remote shared room:", err);
        }
      }

      // If not fetched (or Supabase not configured), create a local placeholder
      if (!meta) {
        const now = new Date().toISOString();
        meta = {
          id: roomId,
          title: "Shared Sketch",
          createdAt: now,
          updatedAt: now,
          position: 0,
        };
        payload = { elements: [], appState: {}, files: {} };
      }

      const { applyRemoteSketch } = await import("@/app/lib/sessions");
      const { refreshFromStorage } = await import("@/app/hooks/useSessions");

      applyRemoteSketch(meta, payload);
      refreshFromStorage();
      setActiveId(roomId);
    };

    void initializeRoom();
  }, [sessions, activeId, setActiveId]);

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
