"use client";

import { useSyncExternalStore, useCallback } from "react";
import {
  subscribeSidebar,
  getSidebarCollapsed,
  setSidebarCollapsed,
} from "@/app/lib/sidebar";

const getServerSnapshot = () => false;

export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarCollapsed,
    getServerSnapshot,
  );

  const toggle = useCallback(
    () => setSidebarCollapsed(!getSidebarCollapsed()),
    [],
  );

  return { collapsed, setCollapsed: setSidebarCollapsed, toggle };
}
