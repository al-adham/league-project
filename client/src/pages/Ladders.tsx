import { Link } from "react-router-dom";
import { useLadders } from "@/api/hooks";
import { gameCode, useGameFilter } from "@/store/gameFilter";
import { SectionLabel, Skeleton } from "@/components/primitives";
import { GameIcon } from "@/components/GameIcon";

export default function Ladders() {
  const { game, platform, region } = useGameFilter();
  // Scope the catalog to the global game/platform/region; the four brackets
  // (1v1–4v4) are shown together. Nothing is fetched until a game is chosen above.
  const { data, isLoading } = useLadders({ game: game ?? undefined, platform, region }, !!game);

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="label mb-1">Ladder Browser</div>
          <h1 className="font-display text-3xl font-bold uppercase tracking-tight text-paper">
            {game ? `${gameCode(game)} · ${platform} · ${region}` : "Choose a game"}
          </h1>
        </div>
        <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
          {game ? "Change game above ↑" : "Pick BO1 or BO2 above ↑"}
        </span>
      </div>

      <SectionLabel>Brackets</SectionLabel>
      {!game ? (
        <div className="border border-line px-4 py-12 text-center font-mono text-xs uppercase tracking-[0.12em] text-muted">
          Choose a game above to see its ladders.
        </div>
      ) : isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (data ?? []).length === 0 ? (
        <div className="border border-line px-4 py-12 text-center font-mono text-xs uppercase tracking-[0.12em] text-muted">
          No ladders for this game / platform / region yet.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {(data ?? []).map((l) => (
            <Link
              key={l.id}
              to={`/ladders/${l.id}`}
              className="group relative block aspect-[16/10] overflow-hidden border border-line transition-transform hover:-translate-y-0.5"
            >
              {/* Full-bleed cover art */}
              <GameIcon
                game={l.game}
                bare
                className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-105"
              />
              {/* Dark wash so the text stays legible */}
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/10" />
              {/* Overlaid content */}
              <div className="relative flex h-full flex-col justify-end p-5">
                <div className="label mb-1 text-white/70">{l.game}</div>
                <div className="font-display text-4xl font-bold uppercase leading-none tracking-tight text-white">
                  {l.mode}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 font-mono text-xs uppercase tracking-[0.1em] text-white/70">
                  <span>
                    {l.platform} · {l.region}
                  </span>
                  <span>{l.team_count ?? 0} teams →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
