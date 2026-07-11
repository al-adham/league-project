import { create } from "zustand";
import { persist } from "zustand/middleware";

/** The two supported titles. `name` is what the ladders API filters on. */
export const GAMES = [
  { code: "BO1", name: "Call of Duty: Black Ops" },
  { code: "BO2", name: "Call of Duty: Black Ops II" },
] as const;

export const PLATFORMS = ["PS4", "PS5"] as const;
export const REGIONS = ["EU", "NA"] as const;

export type GameName = (typeof GAMES)[number]["name"];
export type Platform = (typeof PLATFORMS)[number];
export type Region = (typeof REGIONS)[number];

interface GameFilterState {
  game: GameName | null;
  platform: Platform;
  region: Region;
  set: (patch: Partial<Pick<GameFilterState, "game" | "platform" | "region">>) => void;
}

/**
 * Site-wide game / platform / region selection. Persisted so the choice
 * follows the user across pages and reloads. Drives the ladder catalog. `game`
 * starts unset — a game must be explicitly chosen before ladders are shown.
 * Team-size brackets (1v1–4v4) are browsed as individual ladder cards, not
 * filtered here.
 */
export const useGameFilter = create<GameFilterState>()(
  persist(
    (set) => ({
      game: null,
      platform: "PS5",
      region: "NA",
      set: (patch) => set(patch),
    }),
    { name: "lp-game-filter" }
  )
);

export function gameCode(name: string | null): string {
  if (!name) return "";
  return GAMES.find((g) => g.name === name)?.code ?? name;
}
