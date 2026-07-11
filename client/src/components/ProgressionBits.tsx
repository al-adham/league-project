import type { RankProgress, Trophy, UserBadge } from "@shared/types";

const RARITY_COLOR: Record<Trophy["rarity"], string> = {
  standard: "border-line text-muted",
  gold: "border-accent text-accent",
  platinum: "border-teal text-teal",
};

/** Rank tier name + XP progress bar toward the next tier. */
export function RankBadge({ rank }: { rank: RankProgress | undefined }) {
  if (!rank?.tier) return null;
  const pct = Math.round((rank.progress ?? 0) * 100);
  return (
    <div className="min-w-[200px]">
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em]">
        <span style={{ color: rank.tier.color_hex ?? undefined }}>{rank.tier.name}</span>
        <span className="text-muted">{rank.xp} XP</span>
      </div>
      <div className="mt-1 h-2 w-full border border-line bg-surface">
        <div
          className="h-full bg-accent"
          style={{ width: `${pct}%`, backgroundColor: rank.tier.color_hex ?? undefined }}
        />
      </div>
      {rank.next && (
        <div className="mt-1 font-mono text-[10px] text-muted">
          {rank.next.min_xp - rank.xp} XP to {rank.next.name}
        </div>
      )}
    </div>
  );
}

export function TrophyChip({
  trophy,
  context,
}: {
  trophy: Pick<Trophy, "name" | "rarity" | "type">;
  context?: string | null;
}) {
  return (
    <div className={`border-2 px-3 py-2 ${RARITY_COLOR[trophy.rarity]}`}>
      <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
        <span aria-hidden>{trophy.rarity === "standard" ? "▮" : "★"}</span>
        {trophy.name}
      </div>
      {context && <div className="mt-1 font-mono text-[10px] text-muted">{context}</div>}
    </div>
  );
}

export function BadgeChip({ badge }: { badge: Pick<UserBadge, "name" | "type"> }) {
  return (
    <span className="inline-flex items-center gap-1 border border-accent px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
      ◆ {badge.name}
    </span>
  );
}
