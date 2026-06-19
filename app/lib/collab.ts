import { isSupabaseConfigured, supabase } from "./supabase";

export interface CollabMessage {
  type: "pointer" | "elements";
  userId: string;
  payload: any;
}

export interface CollabProvider {
  subscribe: (onMessage: (msg: CollabMessage) => void) => () => void;
  broadcast: (msg: CollabMessage) => void;
}

// ── User Profiling (Colors & Names) ──────────────────────────────────────────
export interface UserProfile {
  id: string;
  name: string;
  color: {
    background: string;
    stroke: string;
  };
}

const GUEST_KEY = "app_collab_guest";

const COLORS = [
  { background: "#fee2e2", stroke: "#ef4444" }, // Red
  { background: "#dcfce7", stroke: "#22c55e" }, // Green
  { background: "#dbeafe", stroke: "#3b82f6" }, // Blue
  { background: "#fef9c3", stroke: "#eab308" }, // Yellow
  { background: "#f3e8ff", stroke: "#a855f7" }, // Purple
  { background: "#ffe4e6", stroke: "#f43f5e" }, // Rose
  { background: "#ffedd5", stroke: "#f97316" }, // Orange
];

export function getOrCreateUserProfile(supabaseUser: any | null): UserProfile {
  if (supabaseUser) {
    const hash = supabaseUser.id.split("").reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0);
    const color = COLORS[hash % COLORS.length];
    return {
      id: supabaseUser.id,
      name: supabaseUser.user_metadata?.full_name || supabaseUser.email || "User",
      color,
    };
  }

  if (typeof window !== "undefined") {
    const cached = sessionStorage.getItem(GUEST_KEY);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {}
    }

    const randomId = "guest_" + Math.random().toString(36).substring(2, 9);
    const randomNum = Math.floor(Math.random() * 900) + 100;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const profile = {
      id: randomId,
      name: `Guest #${randomNum}`,
      color,
    };
    sessionStorage.setItem(GUEST_KEY, JSON.stringify(profile));
    return profile;
  }

  return { id: "server", name: "System", color: COLORS[0] };
}

// ── Supabase Provider Implementation ──────────────────────────────────────────
class SupabaseCollabProvider implements CollabProvider {
  private channel: any;

  constructor(sessionId: string) {
    if (!supabase) throw new Error("Supabase is not initialized");
    this.channel = supabase.channel(`room:${sessionId}`);
  }

  subscribe(onMessage: (msg: CollabMessage) => void) {
    this.channel
      .on("broadcast", { event: "collab" }, (payload: any) => {
        onMessage(payload.payload);
      })
      .subscribe();

    return () => {
      if (supabase) {
        void supabase.removeChannel(this.channel);
      }
    };
  }

  broadcast(msg: CollabMessage) {
    void this.channel.send({
      type: "broadcast",
      event: "collab",
      payload: msg,
    });
  }
}

// ── Local BroadcastChannel Provider Implementation ───────────────────────────
class LocalCollabProvider implements CollabProvider {
  private channel: BroadcastChannel;

  constructor(sessionId: string) {
    this.channel = new BroadcastChannel(`room:${sessionId}`);
  }

  subscribe(onMessage: (msg: CollabMessage) => void) {
    const listener = (event: MessageEvent) => {
      onMessage(event.data);
    };
    this.channel.addEventListener("message", listener);

    return () => {
      this.channel.removeEventListener("message", listener);
      this.channel.close();
    };
  }

  broadcast(msg: CollabMessage) {
    this.channel.postMessage(msg);
  }
}

// ── Provider Factory ─────────────────────────────────────────────────────────
export function createCollabProvider(sessionId: string): CollabProvider {
  if (isSupabaseConfigured && supabase) {
    return new SupabaseCollabProvider(sessionId);
  }
  return new LocalCollabProvider(sessionId);
}
