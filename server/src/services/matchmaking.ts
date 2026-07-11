import type { RowDataPacket } from "mysql2";
import { queryOne } from "../db/pool.js";
import { badRequest } from "../util/http.js";
import { isPremium } from "./premium.js";

const JOIN_COOLDOWN_HOURS = 24;

/** Pure: is `joinedAt` still within the cooldown window ending `hours` later? */
export function withinCooldown(joinedAt: string | Date, hours: number, now = Date.now()): boolean {
  return now - new Date(joinedAt).getTime() < hours * 3_600_000;
}

/** Pure: are two ratings within `maxDiff` of each other? */
export function withinRatingBand(a: number, b: number, maxDiff: number): boolean {
  return Math.abs(a - b) <= maxDiff;
}

/** A team's current rating on a ladder (defaults to 1000 if not enrolled). */
export async function ladderRating(ladderId: number, teamId: number): Promise<number> {
  const row = await queryOne<RowDataPacket>(
    `SELECT rating FROM ladder_teams WHERE ladder_id = :ladder AND team_id = :team`,
    { ladder: ladderId, team: teamId }
  );
  return row?.rating ?? 1000;
}

/**
 * Enforce the ladder's max rating gap between two teams. Throws 400 when the
 * gap exceeds the ladder's `max_rating_diff`.
 */
export async function assertRatingBand(
  ladderId: number,
  teamA: number,
  teamB: number
): Promise<void> {
  const ladder = await queryOne<RowDataPacket>(
    `SELECT max_rating_diff FROM ladders WHERE id = :id`,
    { id: ladderId }
  );
  const maxDiff = ladder?.max_rating_diff ?? 200;
  const [ra, rb] = await Promise.all([
    ladderRating(ladderId, teamA),
    ladderRating(ladderId, teamB),
  ]);
  if (!withinRatingBand(ra, rb, maxDiff))
    throw badRequest(
      `Rating gap too large: ${Math.abs(ra - rb)} exceeds this ladder's limit of ${maxDiff}`
    );
}

/**
 * Block a rematch between two teams on the same ladder within the last 24h.
 * Looks at the most recent match (any terminal or active state) between them.
 */
export async function assertNotRecentlyPlayed(
  ladderId: number,
  teamA: number,
  teamB: number
): Promise<void> {
  const recent = await queryOne<RowDataPacket>(
    `SELECT id FROM matches
     WHERE ladder_id = :ladder
       AND ((challenger_team_id = :a AND challenged_team_id = :b)
         OR (challenger_team_id = :b AND challenged_team_id = :a))
       AND created_at >= (NOW() - INTERVAL 24 HOUR)
     LIMIT 1`,
    { ladder: ladderId, a: teamA, b: teamB }
  );
  if (recent)
    throw badRequest("These teams already played on this ladder in the last 24 hours");
}

/**
 * Instant-match eligibility: free users must wait 24h after their team joins a
 * new ladder before challenging; premium users have no cooldown.
 */
export async function assertInstantEligible(
  userId: number,
  teamId: number,
  ladderId: number
): Promise<void> {
  if (await isPremium(userId)) return;
  const row = await queryOne<RowDataPacket>(
    `SELECT joined_at FROM ladder_teams WHERE ladder_id = :l AND team_id = :t`,
    { l: ladderId, t: teamId }
  );
  if (!row) return; // enrollment guard handled elsewhere
  if (withinCooldown(row.joined_at, JOIN_COOLDOWN_HOURS))
    throw badRequest(
      `New-ladder cooldown: free teams wait ${JOIN_COOLDOWN_HOURS}h before challenging (Premium skips this)`
    );
}
