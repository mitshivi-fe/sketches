"use client";

import { useSyncExternalStore } from "react";
import {
  subscribeAuth,
  getAuthState,
  signInWithGoogle,
  signOut,
  type AuthState,
} from "@/app/lib/auth";
import { isSupabaseConfigured } from "@/app/lib/supabase";

const SERVER_STATE: AuthState = {
  status: isSupabaseConfigured ? "loading" : "disabled",
  user: null,
};
const getServerSnapshot = (): AuthState => SERVER_STATE;

export function useAuth() {
  const state = useSyncExternalStore(
    subscribeAuth,
    getAuthState,
    getServerSnapshot,
  );

  return {
    status: state.status,
    user: state.user,
    isConfigured: isSupabaseConfigured,
    signIn: signInWithGoogle,
    signOut,
  };
}
