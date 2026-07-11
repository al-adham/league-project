import { Suspense, lazy } from "react";
import { Skeleton } from "./primitives";
import type { TeamHistoryPoint } from "./charts";
import type { LeaderboardRow } from "@shared/types";

// Recharts is ~380KB minified — split it out so only chart pages pay for it.
const RecordTimelineInner = lazy(() =>
  import("./charts").then((m) => ({ default: m.RecordTimeline }))
);
const LeaderboardBarsInner = lazy(() =>
  import("./charts").then((m) => ({ default: m.LeaderboardBars }))
);

export function RecordTimeline(props: { history: TeamHistoryPoint[] }) {
  return (
    <Suspense fallback={<Skeleton className="h-56" />}>
      <RecordTimelineInner {...props} />
    </Suspense>
  );
}

export function LeaderboardBars(props: { rows: LeaderboardRow[]; valueLabel: string }) {
  return (
    <Suspense fallback={<Skeleton className="mb-6 h-40" />}>
      <LeaderboardBarsInner {...props} />
    </Suspense>
  );
}

export type { TeamHistoryPoint };
