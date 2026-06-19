"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { SessionMeta } from "@/app/lib/sessions";
import {
  exportSessionAsJSON,
  exportSessionAsPNG,
  exportSessionAsSVG,
} from "@/app/lib/export";

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function relativeTime(iso: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 604800) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 2592000) return rtf.format(Math.round(diff / 604800), "week");
  return rtf.format(Math.round(diff / 2592000), "month");
}

interface Props {
  session: SessionMeta;
  isActive: boolean;
  isDraggable: boolean;
  isDragging: boolean;
  dropIndicator: "top" | "bottom" | null;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

export default function SessionCard({
  session,
  isActive,
  isDraggable,
  isDragging,
  dropIndicator,
  onSelect,
  onRename,
  onDelete,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: Props) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Fix #6: track export errors to give user visible feedback.
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Focus & select on rename entry (no setState — only DOM side-effect).
  useEffect(() => {
    if (isRenaming) inputRef.current?.select();
  }, [isRenaming]);

  // Close menu on outside click.
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  // Auto-dismiss export error after 4 s.
  useEffect(() => {
    if (!exportError) return;
    const timer = setTimeout(() => setExportError(null), 4000);
    return () => clearTimeout(timer);
  }, [exportError]);

  // Auto-dismiss share success after 4 s.
  useEffect(() => {
    if (!shareSuccess) return;
    const timer = setTimeout(() => setShareSuccess(false), 4000);
    return () => clearTimeout(timer);
  }, [shareSuccess]);

  const handleShare = useCallback(() => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${session.id}`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => {
        setShareSuccess(true);
        setMenuOpen(false);
      })
      .catch(() => {
        setExportError("Failed to copy link.");
      });
  }, [session.id]);

  const commitRename = useCallback(() => {
    const trimmed = renameValue.trim();
    if (trimmed) onRename(trimmed);
    setIsRenaming(false);
  }, [renameValue, onRename]);

  const handleRenameKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") commitRename();
    if (e.key === "Escape") setIsRenaming(false);
  };

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete();
      setMenuOpen(false);
      setConfirmDelete(false);
    } else {
      setConfirmDelete(true);
    }
  };

  // Fix #6: all export handlers await the promise and surface failures.
  const runExport = useCallback(
    (fn: () => Promise<void>) => {
      setMenuOpen(false);
      fn().catch(() => setExportError("Export failed — try again."));
    },
    [],
  );

  const isEmpty = renameValue.trim().length === 0;

  return (
    <div className="relative">
      {/* Top drop indicator */}
      <div
        className={[
          "h-0.5 mx-2 rounded-full transition-opacity",
          dropIndicator === "top" ? "bg-indigo-500 opacity-100" : "opacity-0",
        ].join(" ")}
      />

      <div
        draggable={isDraggable}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onDragEnd={onDragEnd}
        onClick={onSelect}
        className={[
          "group mx-2 my-0.5 rounded-lg px-3 py-2.5 cursor-pointer select-none transition-colors",
          isActive
            ? "bg-indigo-50 dark:bg-indigo-950"
            : "hover:bg-zinc-100 dark:hover:bg-zinc-800",
          isDragging ? "opacity-40" : "",
          isDraggable ? "cursor-grab active:cursor-grabbing" : "",
        ].join(" ")}
      >
        <div className="flex items-center gap-2">
          {isRenaming ? (
            <input
              ref={inputRef}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={handleRenameKey}
              onClick={(e) => e.stopPropagation()}
              className={[
                "flex-1 bg-white dark:bg-zinc-900 rounded px-1.5 py-0.5",
                "text-sm font-medium outline-none transition-colors",
                // Fix #10: red border signals empty/invalid title before submit.
                isEmpty
                  ? "border border-red-400"
                  : "border border-indigo-400",
                "text-zinc-900 dark:text-zinc-100",
              ].join(" ")}
            />
          ) : (
            <span
              className={[
                "flex-1 text-sm font-medium truncate",
                isActive
                  ? "text-indigo-700 dark:text-indigo-300"
                  : "text-zinc-800 dark:text-zinc-200",
              ].join(" ")}
            >
              {session.title}
            </span>
          )}

          {/* Action menu trigger */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
              setConfirmDelete(false);
            }}
            className={[
              "shrink-0 w-6 h-6 flex items-center justify-center rounded",
              "text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300",
              "hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors",
              menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100",
            ].join(" ")}
            aria-label="Actions"
          >
            ⋯
          </button>
        </div>

        <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
          {relativeTime(session.updatedAt)}
        </p>
      </div>

      {/* Bottom drop indicator */}
      <div
        className={[
          "h-0.5 mx-2 rounded-full transition-opacity",
          dropIndicator === "bottom"
            ? "bg-indigo-500 opacity-100"
            : "opacity-0",
        ].join(" ")}
      />

      {/* Export error banner — auto-dismisses after 4 s */}
      {exportError && (
        <div className="mx-2 mt-1 rounded-md bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 px-2 py-1 text-xs text-red-700 dark:text-red-300">
          {exportError}
        </div>
      )}

      {/* Share success banner — auto-dismisses after 4 s */}
      {shareSuccess && (
        <div className="mx-2 mt-1 rounded-md bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300 animate-pulse">
          Collaboration link copied!
        </div>
      )}

      {/* Context menu */}
      {menuOpen && (
        <div
          ref={menuRef}
          className={[
            "absolute right-3 top-10 z-50 w-48 rounded-xl shadow-lg",
            "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700",
            "py-1 text-sm",
          ].join(" ")}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleShare}
            className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-indigo-600 dark:text-indigo-400 font-medium"
          >
            Copy Share Link
          </button>
          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
          <button
            onClick={() => {
              setRenameValue(session.title);
              setIsRenaming(true);
              setMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
          >
            Rename
          </button>
          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
          <button
            onClick={() =>
              runExport(() => exportSessionAsJSON(session.id, session.title))
            }
            className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
          >
            Export as .excalidraw
          </button>
          <button
            onClick={() =>
              runExport(() => exportSessionAsPNG(session.id, session.title))
            }
            className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
          >
            Export as PNG
          </button>
          <button
            onClick={() =>
              runExport(() => exportSessionAsSVG(session.id, session.title))
            }
            className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
          >
            Export as SVG
          </button>
          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
          <button
            onClick={handleDelete}
            className={[
              "w-full text-left px-3 py-2 transition-colors",
              confirmDelete
                ? "bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 font-medium"
                : "hover:bg-zinc-50 dark:hover:bg-zinc-800 text-red-500 dark:text-red-400",
            ].join(" ")}
          >
            {confirmDelete ? "Tap again to confirm" : "Delete"}
          </button>
        </div>
      )}
    </div>
  );
}
