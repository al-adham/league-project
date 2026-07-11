import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LeaderboardRow } from "@shared/types";

// Theme tokens mirrored from tailwind.config.js — recharts needs raw values.
// Dark blue theme: navy surface, near-white text, blue-gray hairlines. Series
// colors brightened so both hold ≥3:1 contrast on the dark surface #0E1526.
const SERIES_WIN = "#34D399"; // bright green — wins
const SERIES_LOSS = "#F87171"; // bright red — losses
const SERIES_BAR = "#3B82F6"; // single-series magnitude — accent-blue bars
const LINE = "#232D47";
const MUTED = "#8B94AD";
const PAPER = "#F2F4F8";
const INK = "#0E1526";

const AXIS_TICK = { fill: MUTED, fontSize: 10, fontFamily: "monospace" } as const;

const TOOLTIP_STYLE = {
  contentStyle: {
    background: INK,
    border: `2px solid ${LINE}`,
    borderRadius: 0,
    fontFamily: "monospace",
    fontSize: 11,
    textTransform: "uppercase" as const,
  },
  labelStyle: { color: MUTED },
  // Values wear text tokens, not the series color (identity comes from the
  // colored indicator recharts renders beside each item).
  itemStyle: { color: PAPER },
  cursor: { fill: "rgba(0,0,0,0.05)" },
};

export interface TeamHistoryPoint {
  match_id: number;
  completed_at: string;
  won: boolean;
  wins: number;
  losses: number;
}

/** Cumulative W/L timeline for a team profile. */
export function RecordTimeline({ history }: { history: TeamHistoryPoint[] }) {
  if (history.length < 2) return null; // one point isn't a trend
  const data = history.map((h, i) => ({
    n: i + 1,
    Wins: h.wins,
    Losses: h.losses,
  }));
  return (
    <div className="border border-line bg-surface p-4">
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={LINE} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="n"
            tick={AXIS_TICK}
            stroke={LINE}
            label={{ value: "MATCH #", position: "insideBottomRight", ...AXIS_TICK }}
          />
          <YAxis allowDecimals={false} tick={AXIS_TICK} stroke={LINE} />
          <Tooltip {...TOOLTIP_STYLE} />
          <Line type="stepAfter" dataKey="Wins" stroke={SERIES_WIN} strokeWidth={2} dot={false} />
          <Line type="stepAfter" dataKey="Losses" stroke={SERIES_LOSS} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
      {/* Legend: colored swatch carries identity; the label wears text tokens. */}
      <div className="mt-2 flex gap-4 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4" style={{ background: SERIES_WIN }} />
          Wins
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4" style={{ background: SERIES_LOSS }} />
          Losses
        </span>
      </div>
    </div>
  );
}

/** Horizontal top-N bar chart for a leaderboard tab. */
export function LeaderboardBars({
  rows,
  valueLabel,
}: {
  rows: LeaderboardRow[];
  valueLabel: string;
}) {
  const top = rows.slice(0, 10).filter((r) => r.value > 0);
  if (top.length < 2) return null;
  const data = top.map((r) => ({
    name: r.tag ? `[${r.tag}]` : r.name.slice(0, 10),
    value: r.value,
  }));
  return (
    <div className="mb-6 border border-line bg-surface p-4">
      <ResponsiveContainer width="100%" height={Math.max(160, data.length * 32)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={LINE} strokeDasharray="2 4" horizontal={false} />
          <XAxis type="number" tick={AXIS_TICK} stroke={LINE} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={AXIS_TICK} stroke={LINE} width={80} />
          <Tooltip {...TOOLTIP_STYLE} formatter={(v) => [v as number, valueLabel]} />
          {/* 4px rounded data-end, square against the baseline. */}
          <Bar dataKey="value" fill={SERIES_BAR} barSize={14} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
