import { useActiveSeason, useActiveXpEvent } from "@/api/hooks";

function countdown(ends: string): string {
  const ms = new Date(ends).getTime() - Date.now();
  if (ms <= 0) return "ending";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * One quiet status line replacing the old stacked season + XP banners.
 * Plain uppercase text on a hairline rule; the roster-lock state is the only
 * thing allowed to carry a signal color.
 */
export function StatusLine() {
  const { data: seasonData } = useActiveSeason();
  const { data: xp } = useActiveXpEvent();
  const season = seasonData?.season;
  if (!season) return null;

  const locked = seasonData?.roster_locked;

  return (
    <div className="border-b border-line bg-ink">
      <div className="mx-auto flex max-w-6xl items-center gap-x-4 gap-y-1 px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted md:px-8">
        <span className="text-paper">{season.name}</span>
        {locked && <span className="text-orange">Roster Locked</span>}
        {xp?.active && xp.event && (
          <span>
            {xp.event.multiplier}× XP
            {xp.ends_at && <span className="text-muted"> · ends {countdown(xp.ends_at)}</span>}
          </span>
        )}
      </div>
    </div>
  );
}
