import { Link } from "react-router-dom";
import type { LadderStanding } from "@shared/types";
import { RatingDelta, Th } from "./primitives";
import { EmptyState } from "@/components/primitives";

export function StandingsTable({ standings }: { standings: LadderStanding[] }) {
  if (standings.length === 0) {
    return (
      <EmptyState>
        No teams enrolled yet.
      </EmptyState>
    );
  }
  return (
    <div className="overflow-x-auto border border-line">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-surface text-left">
            <Th className="w-12">#</Th>
            <Th>Team</Th>
            <Th className="w-12 text-center">W</Th>
            <Th className="w-12 text-center">L</Th>
            <Th className="w-20 text-right">Rating</Th>
            <Th className="w-24 text-right">Trend</Th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {standings.map((s, i) => (
            <tr
              key={s.team_id}
              className={`${i % 2 === 0 ? "bg-ink" : "bg-surfaceAlt"} hover:bg-accent/10`}
            >
              <td className="px-3 py-2 text-muted">{s.rank ?? i + 1}</td>
              <td className="px-3 py-2">
                <Link to={`/teams/${s.team_id}`} className="hover:text-accent">
                  <span className="text-accent">[{s.team_tag}]</span>{" "}
                  <span className="font-sans text-paper">{s.team_name}</span>
                </Link>
              </td>
              <td className="px-3 py-2 text-center text-status-completed">{s.wins}</td>
              <td className="px-3 py-2 text-center text-status-disputed">{s.losses}</td>
              <td className="px-3 py-2 text-right font-bold text-paper">{s.rating}</td>
              <td className="px-3 py-2 text-right">
                <RatingDelta delta={s.trend ?? 0} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
