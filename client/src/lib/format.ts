import type { Ladder } from "@shared/types";

const REGION_NAMES: Record<string, string> = { EU: "Europe", NA: "North America" };

/** Human name for a ladder/match region code ("—" when unset). */
export function regionLabel(region: string | null | undefined): string {
  return (region && REGION_NAMES[region]) || region || "—";
}

/** A ladder's ruleset JSON as an object, or null when absent/invalid. */
export function parseRuleset(ladder: Pick<Ladder, "ruleset">): Record<string, unknown> | null {
  try {
    return ladder.ruleset ? JSON.parse(ladder.ruleset) : null;
  } catch {
    return null;
  }
}

/** Short local date + time, e.g. "Dec 06, 4:30 PM". */
export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  });
}
