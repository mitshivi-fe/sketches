"use client";

import { useState, useEffect, useCallback } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { debounce } from "@/app/lib/debounce";
import type { SessionPayload } from "@/app/lib/sessions";

// Infer onChange parameter types from the component itself.
type OnChangeParams = Parameters<
  NonNullable<React.ComponentProps<typeof Excalidraw>["onChange"]>
>;
type Elements = OnChangeParams[0];
type CanvasAppState = OnChangeParams[1];
type Files = OnChangeParams[2];

// AppState fields worth persisting (omits transient cursor/pointer state).
const PERSIST_KEYS = [
  "viewBackgroundColor",
  "gridSize",
  "gridStep",
  "theme",
  "currentItemStrokeColor",
  "currentItemBackgroundColor",
  "currentItemFillStyle",
  "currentItemStrokeWidth",
  "currentItemStrokeStyle",
  "currentItemRoughness",
  "currentItemOpacity",
  "currentItemFontFamily",
  "currentItemFontSize",
  "currentItemTextAlign",
  "currentItemStartArrowhead",
  "currentItemEndArrowhead",
  "currentItemRoundness",
  "scrollX",
  "scrollY",
  "zoom",
] as const;

type OnSave = (payload: SessionPayload) => void;

// Fix #7: module-level factory keeps the mutable closure entirely outside
// React's state/ref tracking, satisfying both react-hooks/refs and
// react-hooks/immutability. The returned object's methods are called from
// effects and event handlers — never during render.
function makeSaveHandler(initial: OnSave) {
  let current = initial;
  const fn = debounce(
    (elements: Elements, appState: CanvasAppState, files: Files) => {
      const state = appState as unknown as Record<string, unknown>;
      const slim: Record<string, unknown> = {};
      for (const key of PERSIST_KEYS) {
        if (key in state) slim[key] = state[key];
      }
      current({
        elements: elements as unknown as unknown[],
        appState: slim,
        files: files as Record<string, unknown>,
      });
    },
    400,
  );
  return {
    onChange: fn,
    update(cb: OnSave) { current = cb; },
    flush() { fn.flush(); },
  };
}

interface Props {
  sessionId: string;
  initialData: SessionPayload | null;
  theme: "light" | "dark";
  onSave: OnSave;
}

export default function ExcalidrawCanvas({
  initialData,
  theme,
  onSave,
}: Props) {
  // Stable handler — created once per mount, never recreated.
  const [handler] = useState(() => makeSaveHandler(onSave));

  // Keep the handler's inner callback current after every render.
  useEffect(() => {
    handler.update(onSave);
  }, [handler, onSave]);

  // Flush any pending debounced save before the canvas unmounts.
  useEffect(() => {
    return () => handler.flush();
  }, [handler]);

  const handleChange = useCallback(
    (elements: Elements, appState: CanvasAppState, files: Files) => {
      handler.onChange(elements, appState, files);
    },
    [handler],
  );

  return (
    <div className="w-full h-full">
      <Excalidraw
        initialData={
          initialData
            ? {
                elements: initialData.elements as never,
                appState: initialData.appState as never,
                files: initialData.files as never,
              }
            : undefined
        }
        onChange={handleChange}
        theme={theme}
        UIOptions={{
          canvasActions: {
            toggleTheme: false,
            export: false,
          },
        }}
      />
    </div>
  );
}
