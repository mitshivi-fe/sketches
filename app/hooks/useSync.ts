"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "./useAuth";
import { refreshFromStorage } from "./useSessions";
import {
  subscribeSyncStatus,
  getSyncStatus,
  setOnRemoteChange,
  setSyncUser,
  fullSync,
  type SyncStatus,
} from "@/app/lib/sync";

const getServerStatus = (): SyncStatus => "idle";

// Read-only subscription to sync status, for UI that displays it without owning
// the orchestration (which useSync — called once in AppShell — owns).
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    subscribeSyncStatus,
    getSyncStatus,
    getServerStatus,
  );
}

export function useSync() {
  const { user } = useAuth();
  const status = useSyncExternalStore(
    subscribeSyncStatus,
    getSyncStatus,
    getServerStatus,
  );

  // Let the sync engine refresh the session UI after it merges remote data.
  // Registered first (declared before the user effect) so it's in place before
  // the initial sign-in triggers a sync.
  useEffect(() => {
    setOnRemoteChange(refreshFromStorage);
    return () => setOnRemoteChange(null);
  }, []);

  const userId = user?.id ?? null;

  // Drive sync identity: sign-in starts a full sync, sign-out stops it.
  useEffect(() => {
    setSyncUser(userId);
  }, [userId]);

  // Re-sync on reconnect, on tab focus, and on a light periodic poll so changes
  // made on other devices show up without a manual refresh.
  useEffect(() => {
    if (!userId) return;
    const onOnline = () => fullSync();
    const onVisible = () => {
      if (document.visibilityState === "visible") fullSync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") fullSync();
    }, 30000);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [userId]);

  return { status };
}
