import type { RowDataPacket } from "mysql2";
import { pool, query, queryOne } from "../db/pool.js";
import type { PoolConnection } from "mysql2/promise";
import type { RankTier, RankProgress } from "@shared/types.js";

export const XP_WIN_BASE = 50;
export const XP_LOSS = 10;
export const XP_DISPUTE_WIN = 25;
export const XP_TOURNEY_WIN = 200;
export const XP_TOURNEY_SECOND = 100;

/**
 * Pure: XP for a win. Base 50 plus an upset bonus when beating a higher-rated
 * opponent — +1 XP per 10 rating points of positive gap, capped at +50.
 */
export function winXp(winnerRating: number, loserRating: number): number {
  const bonus = Math.max(0, Math.min(50, Math.round((loserRating - winnerRating) / 10)));
  return XP_WIN_BASE + bonus;
}

/** Pure: resolve the tier a given XP total falls into. */
export function resolveTier(xp: number, tiers: RankTier[]): RankTier | null {
  return tiers.find((t) => xp >= t.min_xp && xp <= t.max_xp) ?? null;
}

/** Pure: tier + next-tier progress for an XP total. */
export function rankProgress(xp: number, tiers: RankTier[]): RankProgress {
  const sorted = [...tiers].sort((a, b) => a.min_xp - b.min_xp);
  const tier = resolveTier(xp, sorted);
  const idx = tier ? sorted.findIndex((t) => t.id === tier.id) : -1;
  const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
  let progress = 1;
  if (tier && next) {
    const span = next.min_xp - tier.min_xp;
    progress = span > 0 ? Math.min(1, Math.max(0, (xp - tier.min_xp) / span)) : 1;
  }
  return { tier, next, xp, progress };
}

/**
 * Active XP multiplier for a user: the greater of any active xp_events
 * (site-wide or ladder-scoped) and the user's personal double-XP window.
 * Schema guarantees both tables/columns exist (migrate runs before boot), so
 * SQL errors here are real bugs and must propagate.
 */
export async function getXpMultiplier(userId?: number, ladderId?: number): Promise<number> {
  let mult = 1;
  const row = await queryOne<RowDataPacket>(
    `SELECT MAX(multiplier) AS mult FROM xp_events
     WHERE starts_at <= NOW() AND ends_at >= NOW()
       AND (is_site_wide = TRUE OR ladder_id = :ladder)`,
    { ladder: ladderId ?? null }
  );
  if (row?.mult) mult = Math.max(mult, Number(row.mult));
  if (userId) {
    const personal = await queryOne<RowDataPacket>(
      `SELECT 1 AS active FROM users WHERE id = :u AND double_xp_until > NOW()`,
      { u: userId }
    );
    if (personal) mult = Math.max(mult, 2);
  }
  return mult > 0 ? mult : 1;
}

/**
 * Award XP to a single user (applies the active multiplier). Uses the given
 * connection when inside a transaction.
 */
export async function awardXp(
  userId: number,
  amount: number,
  ladderId?: number,
  conn?: PoolConnection
): Promise<void> {
  const mult = await getXpMultiplier(userId, ladderId);
  const final = Math.round(amount * mult);
  const runner = conn ?? pool;
  await runner.execute(`UPDATE users SET xp = xp + :xp WHERE id = :id`, {
    xp: final,
    id: userId,
  });
}

/**
 * Award match XP to every listed player: winners get winXp (rating-aware),
 * losers get a flat participation amount. Multiplier applied per-user.
 */
export async function awardMatchXp(
  conn: PoolConnection,
  matchId: number,
  ladderId: number,
  winnerTeamId: number,
  winnerRating: number,
  loserRating: number
): Promise<void> {
  const [players] = await conn.query<RowDataPacket[]>(
    `SELECT user_id, team_id FROM match_players WHERE match_id = :m`,
    { m: matchId }
  );
  const win = winXp(winnerRating, loserRating);
  for (const p of players) {
    const amount = p.team_id === winnerTeamId ? win : XP_LOSS;
    await awardXp(p.user_id as number, amount, ladderId, conn);
  }
}

/** Fetch all rank tiers (ascending). */
export async function getTiers(): Promise<RankTier[]> {
  return query<RankTier & RowDataPacket>(`SELECT * FROM rank_tiers ORDER BY min_xp ASC`);
}

/** Compute a user's rank progress from the live tier table. */
export async function getUserRank(xp: number): Promise<RankProgress> {
  return rankProgress(xp, await getTiers());
}
