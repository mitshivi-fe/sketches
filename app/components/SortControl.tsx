"use client";

import { useSortMode } from "@/app/hooks/useSortMode";
import type { SortMode } from "@/app/lib/sort";

const OPTIONS: { value: SortMode; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "updated", label: "Recent" },
  { value: "name", label: "Name" },
];

export default function SortControl() {
  const { mode, setMode } = useSortMode();

  return (
    <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden text-xs">
      {OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          onClick={() => setMode(value)}
          className={[
            "flex-1 py-1 px-2 transition-colors",
            mode === value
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
