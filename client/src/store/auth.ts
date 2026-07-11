import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@shared/types";

interface AuthState {
  accessToken: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setAuth: (accessToken, user) => set({ accessToken, user }),
      setUser: (user) => set({ user }),
      clear: () => set({ accessToken: null, user: null }),
    }),
    {
      name: "leagueplay-auth",
      // Only persist the user; access token lives in memory + refreshed via cookie.
      partialize: (s) => ({ user: s.user }),
    }
  )
);
