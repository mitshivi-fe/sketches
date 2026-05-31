"use client";

import { useTheme } from "@/app/hooks/useTheme";
import type { ThemePreference } from "@/app/lib/theme";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
  { value: "dark", label: "Dark" },
];

export default function ThemeToggle() {
  const { preference, setPreference } = useTheme();

  return (
    <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden text-xs">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          onClick={() => setPreference(value)}
          className={[
            "flex-1 py-1 px-2 transition-colors",
            preference === value
              ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium"
              : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800",
          ].join(" ")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
