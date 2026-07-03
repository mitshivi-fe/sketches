"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Excalidraw, reconcileElements } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { debounce } from "@/app/lib/debounce";
import type { SessionPayload } from "@/app/lib/sessions";
import { createCollabProvider, getOrCreateUserProfile } from "@/app/lib/collab";
import { useAuth } from "@/app/hooks/useAuth";
import AIChatbox from "./AIChatbox";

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
  sessionId,
  initialData,
  theme,
  onSave,
}: Props) {
  // Stable handler — created once per mount, never recreated.
  const [handler] = useState(() => makeSaveHandler(onSave));

  // Excalidraw Imperative API ref
  const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);

  // Active Collaborators Map
  const [collaborators, setCollaborators] = useState<Map<string, any>>(new Map());

  // AI Chat Panel State
  const [chatOpen, setChatOpen] = useState(false);

  // Toggle AI Assistant panel via keyboard shortcut (Alt + A / Option + A)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable);

      if (isTyping) return;

      if (e.altKey && (e.key === "a" || e.key === "A")) {
        e.preventDefault();
        setChatOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // User Profile
  const { user } = useAuth();
  const myProfile = useMemo(() => getOrCreateUserProfile(user), [user]);

  // Keep track of active provider
  const providerRef = useRef<any>(null);

  // Avoid broadcast loops for incoming changes
  const isIncomingRemoteUpdateRef = useRef(false);

  // Remember what shape versions we last broadcasted to prevent duplicate network calls
  const lastBroadcastVersionsRef = useRef<Map<string, number>>(new Map());

  // Keep the handler's inner callback current after every render.
  useEffect(() => {
    handler.update(onSave);
  }, [handler, onSave]);

  // Flush any pending debounced save before the canvas unmounts.
  useEffect(() => {
    return () => handler.flush();
  }, [handler]);

  // Setup collaboration provider & message listeners
  useEffect(() => {
    const provider = createCollabProvider(sessionId);
    providerRef.current = provider;

    const unsubscribe = provider.subscribe((msg) => {
      if (msg.userId === myProfile.id) return; // Ignore our own broadcasts

      if (msg.type === "pointer") {
        setCollaborators((prev) => {
          const next = new Map(prev);
          if (!msg.payload.pointer) {
            next.delete(msg.userId);
          } else {
            next.set(msg.userId, msg.payload);
          }
          return next;
        });
      } else if (msg.type === "elements") {
        if (!excalidrawAPI) return;

        isIncomingRemoteUpdateRef.current = true;
        const localElements = excalidrawAPI.getSceneElementsIncludingDeleted();
        const localAppState = excalidrawAPI.getAppState();

        const merged = reconcileElements(localElements, msg.payload, localAppState);

        // Update scene with reconciled elements
        excalidrawAPI.updateScene({
          elements: merged,
        });

        // Also update our versions ref so we don't broadcast these back
        for (const el of merged) {
          lastBroadcastVersionsRef.current.set(el.id, el.version);
        }
      }
    });

    return () => {
      // Broadcast disconnect to other clients
      provider.broadcast({
        type: "pointer",
        userId: myProfile.id,
        payload: {
          pointer: undefined,
          username: myProfile.name,
        },
      });
      unsubscribe();
      providerRef.current = null;
    };
  }, [sessionId, excalidrawAPI, myProfile]);

  // Sync Pointer movements
  const lastPointerBroadcastRef = useRef(0);
  const handlePointerUpdate = useCallback((payload: any) => {
    if (!providerRef.current) return;
    const now = Date.now();
    if (now - lastPointerBroadcastRef.current < 50) return;
    lastPointerBroadcastRef.current = now;

    providerRef.current.broadcast({
      type: "pointer",
      userId: myProfile.id,
      payload: {
        pointer: payload.pointer,
        button: payload.button,
        username: myProfile.name,
        color: myProfile.color,
        avatarUrl: user?.avatarUrl || undefined,
      },
    });
  }, [myProfile, user]);

  const handleChange = useCallback(
    (elements: Elements, appState: CanvasAppState, files: Files) => {
      // Auto-save locally
      handler.onChange(elements, appState, files);

      if (!providerRef.current) return;

      // If this change came from an incoming remote update, skip broadcasting
      if (isIncomingRemoteUpdateRef.current) {
        isIncomingRemoteUpdateRef.current = false;
        return;
      }

      // Check if elements versions actually changed
      let hasChanges = false;
      const currentVersions = new Map<string, number>();

      for (const el of elements) {
        currentVersions.set(el.id, el.version);
        const prevVersion = lastBroadcastVersionsRef.current.get(el.id);
        if (prevVersion === undefined || prevVersion < el.version) {
          hasChanges = true;
        }
      }

      if (lastBroadcastVersionsRef.current.size !== currentVersions.size) {
        hasChanges = true;
      }

      if (hasChanges) {
        lastBroadcastVersionsRef.current = currentVersions;
        providerRef.current.broadcast({
          type: "elements",
          userId: myProfile.id,
          payload: elements,
        });
      }
    },
    [handler, myProfile.id],
  );

  // Push active collaborators list to Excalidraw scene state
  useEffect(() => {
    if (excalidrawAPI) {
      excalidrawAPI.updateScene({
        collaborators,
      });
    }
  }, [excalidrawAPI, collaborators]);

  return (
    <div className="flex w-full h-full overflow-hidden bg-white dark:bg-zinc-900">
      <div className="flex-1 min-w-0 h-full relative">
        <Excalidraw
          excalidrawAPI={setExcalidrawAPI}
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
          onPointerUpdate={handlePointerUpdate}
          theme={theme}
          renderTopRightUI={() => (
            <button
              onClick={() => setChatOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 h-9 rounded-lg font-medium transition-all text-xs border cursor-pointer ${
                chatOpen
                  ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
                  : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-850 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              }`}
            >
              <span>✨</span>
              <span>AI Assistant</span>
            </button>
          )}
          UIOptions={{
            canvasActions: {
              toggleTheme: false,
              export: false,
            },
          }}
        />
      </div>

      {chatOpen && (
        <div className="w-80 shrink-0 border-l border-zinc-200 dark:border-zinc-800 h-full relative">
          <AIChatbox 
            onClose={() => setChatOpen(false)} 
            excalidrawAPI={excalidrawAPI}
          />
        </div>
      )}
    </div>
  );
}
