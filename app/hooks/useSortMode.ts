"use client";

import { useSyncExternalStore } from "react";
import {
  subscribeSort,
  getSortMode,
  setSortMode,
  type SortMode,
} from "@/app/lib/sort";

const getServerSnapshot = (): SortMode => "manual";

export function useSortMode() {
  const mode = useSyncExternalStore(
    subscribeSort,
    getSortMode,
    getServerSnapshot,
  );

  return { mode, setMode: setSortMode };
}
