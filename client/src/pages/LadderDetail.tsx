import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useJoinLadder,
  useLadder,
  useLadderStandings,
  useMatches,
  useMe,
} from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { StandingsTable } from "@/components/StandingsTable";
import { SeasonPicker } from "@/components/SeasonPicker";
import { MatchCard } from "@/components/MatchCard";
import { SectionLabel, Skeleton } from "@/components/primitives";
import { GameIcon } from "@/components/GameIcon";
import { CreateMatchWizard } from "@/components/CreateMatchWizard";

export default function LadderDetail() {
  const { id } = useParams();
  const ladderId = Number(id);
  const { data: ladder, isLoading } = useLadder(ladderId);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const { data: seasonStandings } = useLadderStandings(ladderId, seasonId);
  const { data: matches } = useMatches({ ladder_id: ladderId });
  const user = useAuth((s) => s.user);
  const { data: me } = useMe(!!user);
  const join = useJoinLadder(ladderId);
  const [showWizard, setShowWizard] = useState(false);

  const enrolledTeamIds = new Set((ladder?.standings ?? []).map((s) => s.team_id));
  const myTeams = me?.teams ?? [];
  const myEnrolledTeam = myTeams.find((t) => enrolledTeamIds.has(t.id));
  const myUnenrolledTeam = myTeams.find((t) => !enrolledTeamIds.has(t.id));

  if (isLoading) return <Skeleton className="h-64" />;
  if (!ladder) return <div className="font-mono text-muted">Ladder not found.</div>;

  let ruleset: Record<string, unknown> | null = null;
  try {
    ruleset = ladder.ruleset ? JSON.parse(ladder.ruleset) : null;
  } catch {
    ruleset = null;
  }

  return (
    <div>
      <div className="card mb-6 flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <GameIcon game={ladder.game} className="h-12 w-12" />
          <div>
            <div className="label mb-1">{ladder.game}</div>
            <h1 className="font-mono text-3xl font-bold uppercase tracking-tight text-paper">
              {ladder.name}
            </h1>
            <div className="mt-2 flex gap-2">
              <Tag>{ladder.mode}</Tag>
              {ladder.format && <Tag>{ladder.format}</Tag>}
              <Tag>{ladder.platform}</Tag>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Link to={`/ladders/${ladderId}/finder`} className="btn btn-ghost">
            <span>Match Finder</span>
          </Link>
          {myEnrolledTeam ? (
            <button className="btn btn-accent" onClick={() => setShowWizard(true)}>
              Create Match
            </button>
          ) : myUnenrolledTeam ? (
            <button
              className="btn btn-accent"
              disabled={join.isPending}
              onClick={() => join.mutate(myUnenrolledTeam.id)}
            >
              {join.isPending ? "Joining…" : `Enroll [${myUnenrolledTeam.tag}]`}
            </button>
          ) : user ? (
            <Link to="/teams/create" className="btn btn-accent">
              <span>Create a Team</span>
            </Link>
          ) : (
            <Link to="/login" className="btn btn-ghost">
              <span>Login to Compete</span>
            </Link>
          )}
        </div>
      </div>

      {showWizard && myEnrolledTeam && (
        <CreateMatchWizard
          ladder={ladder}
          teamId={myEnrolledTeam.id}
          teamTag={myEnrolledTeam.tag}
          onClose={() => setShowWizard(false)}
        />
      )}

      <div className="mb-6">
        <SectionLabel>Settings &amp; Rules</SectionLabel>
        <div className="border border-line">
          <RulePanel title="Match Settings" defaultOpen>
            <RuleRow k="Game" v={ladder.game} />
            <RuleRow k="Platform" v={ladder.platform} />
            <RuleRow k="Region" v={ladder.region === "EU" ? "Europe" : ladder.region === "NA" ? "North America" : "—"} />
            <RuleRow k="Bracket" v={ladder.mode} />
            {ladder.format && <RuleRow k="Game mode" v={ladder.format} />}
          </RulePanel>
          {ruleset && (
            <RulePanel title="Ruleset">
              {Object.entries(ruleset).map(([k, v]) => (
                <RuleRow key={k} k={k.replace(/_/g, " ")} v={String(v)} />
              ))}
            </RulePanel>
          )}
          {(ladder.map_pool ?? []).length > 0 && (
            <RulePanel title="Maps">
              <div className="flex flex-wrap gap-2 px-4 py-3">
                {(ladder.map_pool ?? []).map((m) => (
                  <span key={m} className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted">
                    {m}
                  </span>
                ))}
              </div>
            </RulePanel>
          )}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>Standings</SectionLabel>
        <SeasonPicker value={seasonId} onChange={setSeasonId} />
      </div>
      <StandingsTable standings={seasonStandings ?? ladder.standings} />

      <div className="mt-8">
        <SectionLabel>Recent Matches</SectionLabel>
        <div className="grid gap-3 md:grid-cols-2">
          {(matches ?? []).slice(0, 8).map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
          {(matches ?? []).length === 0 && (
            <div className="md:col-span-2 border border-line bg-surface px-4 py-8 text-center font-mono text-xs text-muted">
              No matches yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-muted">
      {children}
    </span>
  );
}

function RulePanel({
  title,
  defaultOpen,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="border-b border-line last:border-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left font-mono text-xs uppercase tracking-[0.12em] text-paper hover:bg-surfaceAlt"
      >
        <span className="text-accent">{open ? "–" : "+"}</span>
        {title}
      </button>
      {open && <div className="bg-surface">{children}</div>}
    </div>
  );
}

function RuleRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-xs first:border-0">
      <span className="uppercase tracking-[0.1em] text-muted">{k}</span>
      <span className="text-paper">{v}</span>
    </div>
  );
}
