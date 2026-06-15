import { supabase } from "./supabase";
import type { SessionPayload } from "./sessions";

// Metadata-only view of a remote sketch (no heavy `data` column) — keeps the
// sidebar reconcile fast, mirroring the local metadata/payload split.
export interface RemoteMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  position: number;
  deletedAt: string | null;
}

// Row shape pushed to Supabase. `user_id` is required for RLS insert checks.
export interface RemoteUpsert {
  id: string;
  user_id: string;
  title: string;
  data: SessionPayload;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

const TABLE = "sketches";

const EMPTY_PAYLOAD: SessionPayload = { elements: [], appState: {}, files: {} };

type MetaRow = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  position: number | null;
  deleted_at: string | null;
};

function mapMeta(row: MetaRow): RemoteMeta {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    position: row.position ?? 0,
    deletedAt: row.deleted_at,
  };
}

// Fetch all rows for the current user (including tombstones, so deletes
// propagate). Selects everything except the heavy `data` column.
export async function fetchRemoteMeta(): Promise<RemoteMeta[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from(TABLE)
    .select("id,title,created_at,updated_at,position,deleted_at");
  if (error) throw error;
  return (data as MetaRow[]).map(mapMeta);
}

// Lazily fetch a single sketch's canvas payload.
export async function fetchRemotePayload(
  id: string,
): Promise<SessionPayload | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(TABLE)
    .select("data")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return ((data as { data: SessionPayload }).data ?? EMPTY_PAYLOAD) as SessionPayload;
}

// Insert-or-update a full sketch (used for both new pushes and edits).
export async function upsertRemote(row: RemoteUpsert): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(TABLE).upsert(row, { onConflict: "id" });
  if (error) throw error;
}

// Soft-delete: set the tombstone so other devices remove it on their next pull.
export async function softDeleteRemote(
  id: string,
  userId: string,
  deletedAt: string,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from(TABLE)
    .update({ deleted_at: deletedAt, updated_at: deletedAt })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}
