import { useEffect, useRef, useState } from "react";
import { useMyMatches } from "@/api/hooks";
import { MatchCard } from "@/components/MatchCard";
import { SectionLabel, Skeleton } from "@/components/primitives";
import type { Match, MatchStatus } from "@shared/types";

const TABS: { key: string; label: string; statuses: MatchStatus[] }[] = [
  { key: "pending", label: "Pending", statuses: ["pending"] },
  { key: "active", label: "Active", statuses: ["accepted", "in_progress"] },
  { key: "awaiting", label: "Awaiting Result", statuses: ["awaiting_results"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "disputed", label: "Disputed", statuses: ["disputed"] },
];

export default function Matches() {
  const { data: mine = [], isLoading } = useMyMatches();
  const [tab, setTab] = useState("pending");

  // Pending is the default tab, but it's frequently empty (e.g. a player whose
  // matches are all completed). Once matches load, jump to the first tab that
  // actually has something rather than showing a false "Nothing here." on a
  // tab the user never chose. Only do this once, so it never fights a manual
  // tab click afterward.
  const autoSelected = useRef(false);
  useEffect(() => {
    if (isLoading || autoSelected.current) return;
    autoSelected.current = true;
    if (countFor(mine, TABS.find((t) => t.key === "pending")!.statuses) === 0) {
      const firstNonEmpty = TABS.find((t) => countFor(mine, t.statuses) > 0);
      if (firstNonEmpty) setTab(firstNonEmpty.key);
    }
  }, [isLoading, mine]);

  const active = TABS.find((t) => t.key === tab)!;
  const shown = mine.filter((m) => active.statuses.includes(m.status));

  return (
    <div>
      <SectionLabel>My Matches</SectionLabel>
      <div className="mb-6 flex flex-wrap gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`border-b-2 px-4 py-2 font-mono text-xs uppercase tracking-widest ${
              tab === t.key
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-paper"
            }`}
          >
            {t.label}{" "}
            <span className="opacity-60">
              {countFor(mine, t.statuses)}
            </span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
          {shown.length === 0 && (
            <div className="md:col-span-2 border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
              Nothing here.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function countFor(matches: Match[], statuses: MatchStatus[]): number {
  return matches.filter((m) => statuses.includes(m.status)).length;
}
