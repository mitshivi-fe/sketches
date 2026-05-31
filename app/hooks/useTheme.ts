"use client";

import { useSyncExternalStore, useEffect } from "react";
import {
  subscribeTheme,
  getThemePreference,
  setThemePreference,
  resolveTheme,
  type ThemePreference,
} from "@/app/lib/theme";

const getServerSnapshot = (): ThemePreference => "system";

export function useTheme() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemePreference,
    getServerSnapshot,
  );

  const resolved = resolveTheme(preference);

  useEffect(() => {
    const html = document.documentElement;
    if (resolved === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
  }, [resolved]);

  return { preference, resolved, setPreference: setThemePreference };
}
