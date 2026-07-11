import { Link } from "react-router-dom";
import { useLadders, usePotwCurrent, useStats } from "@/api/hooks";
import { gameCode, useGameFilter } from "@/store/gameFilter";
import { SectionLabel, Skeleton } from "@/components/primitives";
import { GameIcon, gameArt } from "@/components/GameIcon";

export default function Home() {
  const { game } = useGameFilter();
  const { data: stats } = useStats();
  const { data: ladders, isLoading } = useLadders();
  const heroArt = game ? gameArt(game) : undefined;

  return (
    <div>
      {/* Hero — selected game's box art under a dark wash */}
      <section className="relative -mx-4 border-b border-line md:-mx-8">
        {heroArt && (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${heroArt})` }}
            aria-hidden
          />
        )}
        <div
          className="relative bg-gradient-to-r from-ink via-ink/85 to-ink/40 px-4 pb-16 pt-8 md:px-8 md:pb-24 md:pt-12"
          style={heroArt ? undefined : { background: "none" }}
        >
          <div className="label mb-8">Competitive CoD Ladders</div>
          {game ? (
            <>
              <h1 className="max-w-4xl font-display text-5xl font-bold leading-[0.95] tracking-tight md:text-7xl">
                {game}
              </h1>
              <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted">
                Ranked ladders from 1v1 Search &amp; Destroy to 4v4 objective play.
                Challenge teams, post results, watch your rating move.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link to="/ladders" className="btn btn-accent">
                  <span>Browse {gameCode(game)} Ladders →</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="max-w-4xl font-display text-5xl font-bold leading-[0.95] tracking-tight md:text-7xl">
                Register your team.
                <br />
                Climb the ladder.
                <br />
                Settle it in-game.
              </h1>
              <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted">
                GameBattles-style ladders for classic console CoD. Pick your game
                above, challenge teams, post results, watch your rating move.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Link to="/register" className="btn btn-accent">
                  <span>Get Started</span>
                </Link>
                <Link to="/ladders" className="btn btn-ghost">
                  <span>Browse Ladders</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Stats — plain numeric row */}
      <section className="grid grid-cols-1 divide-y divide-line border-b border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Stat label="Matches Played" value={stats?.matches_played ?? 0} />
        <Stat label="Teams Registered" value={stats?.teams_registered ?? 0} />
        <Stat label="Active Ladders" value={stats?.active_ladders ?? 0} />
      </section>

      {/* Players of the Week — live top 3 by wins */}
      <PlayersOfTheWeek />

      {/* Featured ladders */}
      <section className="pt-12">
        <SectionLabel>Featured Ladders</SectionLabel>
        {isLoading ? (
          <div className="grid gap-3 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {ladders?.slice(0, 6).map((l) => (
              <Link key={l.id} to={`/ladders/${l.id}`} className="card group block p-5">
                <div className="flex items-center justify-between">
                  <div className="label mb-3">
                    {l.mode} · {l.platform}
                  </div>
                  <GameIcon game={l.game} className="h-7 w-7" />
                </div>
                <div className="font-display text-xl font-bold uppercase tracking-tight text-paper">
                  {l.name}
                </div>
                <div className="mt-2 text-xs text-muted">{l.game}</div>
                <div className="mt-4 font-mono text-xs uppercase tracking-[0.12em] text-muted">
                  {l.team_count ?? 0} Teams →
                </div>
              </Link>
            ))}
            {ladders?.length === 0 && (
              <div className="col-span-3 border border-line px-4 py-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-muted">
                No ladders yet.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** Live top-3 win standings for the current week, minimalist cards. */
function PlayersOfTheWeek() {
  const { data: top } = usePotwCurrent();
  if (!top || top.length === 0) return null;

  return (
    <section className="border-b border-line pb-12 pt-12">
      <SectionLabel>Players of the Week</SectionLabel>
      <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        Most wins in the last 7 days — standings reset weekly
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {top.map((p, i) => (
          <div key={p.user_id} className="card flex items-center gap-4 p-5">
            <div className="relative h-12 w-12 shrink-0 border border-line bg-surfaceAlt">
              <div className="flex h-full w-full items-center justify-center font-mono text-lg text-accent">
                {p.username[0]?.toUpperCase()}
              </div>
              {p.avatar_url && (
                <img
                  src={p.avatar_url}
                  alt=""
                  onError={(e) => e.currentTarget.remove()}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center border border-line font-mono text-[10px] text-muted">
                  {i + 1}
                </span>
                <span className="truncate font-display font-bold uppercase text-paper">
                  {p.username}
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-muted">
                <span className="text-status-completed">{p.wins}W</span> this week
              </div>
            </div>
            <Link
              to={`/profile/${p.user_id}`}
              className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted hover:text-paper"
            >
              Profile →
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-2 py-8 sm:px-6">
      <div className="font-display text-5xl font-bold tabular-nums text-paper md:text-6xl">
        {value}
      </div>
      <div className="label mt-2">{label}</div>
    </div>
  );
}
