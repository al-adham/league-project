import type { RowDataPacket } from "mysql2";
import { withTransaction } from "../db/pool.js";
import { computeEloUpdate } from "./elo.js";
import { notifyTeam } from "./notifications.js";
import { awardMatchXp } from "./xp.js";
import { checkMilestoneTrophies } from "./trophies.js";
import { createDispute } from "./disputes.js";
import type { MatchStatus } from "@shared/types.js";

interface MatchRow extends RowDataPacket {
  id: number;
  ladder_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  status: MatchStatus;
}

interface ResultRow extends RowDataPacket {
  submitting_team_id: number;
  winner_team_id: number;
}

interface LadderTeamRow extends RowDataPacket {
  team_id: number;
  rating: number;
}

/**
 * Called after a result is submitted. If both teams have submitted:
 *  - agree on winner  -> COMPLETED (+ELO, +records, notify)
 *  - disagree         -> DISPUTED (notify both)
 * Returns the new status (or current status if still waiting on a submission).
 */
export async function tryResolveMatch(matchId: number): Promise<MatchStatus> {
  return withTransaction(async (conn) => {
    const [matchRows] = await conn.query<MatchRow[]>(
      `SELECT * FROM matches WHERE id = :id FOR UPDATE`,
      { id: matchId }
    );
    const match = matchRows[0];
    if (!match) throw new Error(`Match ${matchId} not found`);

    if (match.status === "completed" || match.status === "disputed") {
      return match.status;
    }

    const [results] = await conn.query<ResultRow[]>(
      `SELECT submitting_team_id, winner_team_id FROM match_results WHERE match_id = :id`,
      { id: matchId }
    );

    // Need both teams' submissions before resolving.
    if (results.length < 2) {
      await conn.query(
        `UPDATE matches SET status = 'awaiting_results' WHERE id = :id`,
        { id: matchId }
      );
      return "awaiting_results";
    }

    const winners = new Set(results.map((r) => r.winner_team_id));
    if (winners.size !== 1) {
      // Conflict -> dispute
      await conn.query(`UPDATE matches SET status = 'disputed' WHERE id = :id`, {
        id: matchId,
      });
      // Auto-open an enriched dispute ticket (community vote or staff review).
      // System-filed on the challenger's behalf — neither side "filed" a conflict.
      const [challengerResult] = await conn.query<RowDataPacket[]>(
        `SELECT submitting_user_id FROM match_results
         WHERE match_id = :m AND submitting_team_id = :t LIMIT 1`,
        { m: matchId, t: match.challenger_team_id }
      );
      const filedByUser =
        (challengerResult[0]?.submitting_user_id as number) ?? 0;
      if (filedByUser) {
        await createDispute(
          conn,
          matchId,
          match.challenger_team_id,
          filedByUser,
          "Automatic: result submissions conflict",
          null
        );
      }
      await notifyTeam(match.challenger_team_id, "match_disputed", { match_id: matchId }, undefined, conn);
      await notifyTeam(match.challenged_team_id, "match_disputed", { match_id: matchId }, undefined, conn);
      return "disputed";
    }

    // Agreement: finalize.
    const winnerTeamId = [...winners][0];
    const loserTeamId =
      winnerTeamId === match.challenger_team_id
        ? match.challenged_team_id
        : match.challenger_team_id;

    await finalizeMatch(conn, match, winnerTeamId, loserTeamId);
    return "completed";
  });
}

/**
 * Apply records + ELO for a decided match and mark it completed.
 * Shared by auto-resolution and admin dispute resolution.
 */
export async function finalizeMatch(
  conn: import("mysql2/promise").PoolConnection,
  match: { id: number; ladder_id: number; challenger_team_id: number; challenged_team_id: number },
  winnerTeamId: number,
  loserTeamId: number
): Promise<{ winnerDelta: number; loserDelta: number }> {
  const [ratings] = await conn.query<LadderTeamRow[]>(
    `SELECT team_id, rating FROM ladder_teams
     WHERE ladder_id = :ladder AND team_id IN (:w, :l)`,
    { ladder: match.ladder_id, w: winnerTeamId, l: loserTeamId }
  );
  const winnerRating = ratings.find((r) => r.team_id === winnerTeamId)?.rating ?? 1000;
  const loserRating = ratings.find((r) => r.team_id === loserTeamId)?.rating ?? 1000;

  const update = computeEloUpdate(winnerRating, loserRating);

  // Ladder-scoped records + rating.
  await conn.query(
    `UPDATE ladder_teams SET wins = wins + 1, rating = :rating, last_delta = :delta
     WHERE ladder_id = :ladder AND team_id = :team`,
    { rating: update.winner.rating, delta: update.winner.delta, ladder: match.ladder_id, team: winnerTeamId }
  );
  await conn.query(
    `UPDATE ladder_teams SET losses = losses + 1, rating = :rating, last_delta = :delta
     WHERE ladder_id = :ladder AND team_id = :team`,
    { rating: update.loser.rating, delta: update.loser.delta, ladder: match.ladder_id, team: loserTeamId }
  );

  // Global team records + rating (all-time aggregate, never reset).
  await conn.query(
    `UPDATE teams SET wins = wins + 1, rating = :rating WHERE id = :team`,
    { rating: update.winner.rating, team: winnerTeamId }
  );
  await conn.query(
    `UPDATE teams SET losses = losses + 1, rating = :rating WHERE id = :team`,
    { rating: update.loser.rating, team: loserTeamId }
  );

  // Per-season records for the active season (season-scoped rating).
  await updateSeasonRecords(conn, match.ladder_id, winnerTeamId, loserTeamId, update);

  // Per-player career records for whoever was listed in the lineup.
  await updatePlayerRecords(conn, match.id, winnerTeamId, loserTeamId);

  // Player XP (rating-aware win bonus + participation), then milestone trophies.
  await awardMatchXp(conn, match.id, match.ladder_id, winnerTeamId, winnerRating, loserRating);
  await checkMilestoneTrophies(conn, match.id);

  await conn.query(
    `UPDATE matches SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = :id`,
    { id: match.id }
  );

  await recomputeRanks(conn, match.ladder_id);

  await notifyTeam(
    winnerTeamId,
    "match_completed",
    { match_id: match.id, won: true, rating_delta: update.winner.delta },
    undefined,
    conn
  );
  await notifyTeam(
    loserTeamId,
    "match_completed",
    { match_id: match.id, won: false, rating_delta: update.loser.delta },
    undefined,
    conn
  );

  return { winnerDelta: update.winner.delta, loserDelta: update.loser.delta };
}

type Conn = import("mysql2/promise").PoolConnection;
type EloUpdate = ReturnType<typeof computeEloUpdate>;

/**
 * Upsert per-season win/loss/rating for both teams under the active season.
 * No-op if no season is active.
 */
async function updateSeasonRecords(
  conn: Conn,
  ladderId: number,
  winnerTeamId: number,
  loserTeamId: number,
  update: EloUpdate
): Promise<void> {
  const [seasonRows] = await conn.query<RowDataPacket[]>(
    `SELECT id FROM seasons WHERE is_active = TRUE LIMIT 1`
  );
  const seasonId = seasonRows[0]?.id;
  if (!seasonId) return;

  const upsert = async (
    teamId: number,
    isWinner: boolean,
    rating: number
  ): Promise<void> => {
    await conn.query(
      `INSERT INTO season_records
         (season_id, ladder_id, team_id, wins, losses, rating, peak_rating)
       VALUES (:season, :ladder, :team, :w, :l, :rating, :rating)
       ON DUPLICATE KEY UPDATE
         wins = wins + :w, losses = losses + :l,
         rating = :rating, peak_rating = GREATEST(peak_rating, :rating)`,
      {
        season: seasonId,
        ladder: ladderId,
        team: teamId,
        w: isWinner ? 1 : 0,
        l: isWinner ? 0 : 1,
        rating,
      }
    );
  };
  await upsert(winnerTeamId, true, update.winner.rating);
  await upsert(loserTeamId, false, update.loser.rating);
}

/**
 * Update individual career records for the players listed in match_players.
 * Falls back to no-op when no lineup was recorded (e.g. legacy matches).
 */
async function updatePlayerRecords(
  conn: Conn,
  matchId: number,
  winnerTeamId: number,
  loserTeamId: number
): Promise<void> {
  await conn.query(
    `UPDATE users u
     JOIN match_players mp ON mp.user_id = u.id
     SET u.total_wins = u.total_wins + 1
     WHERE mp.match_id = :match AND mp.team_id = :team`,
    { match: matchId, team: winnerTeamId }
  );
  await conn.query(
    `UPDATE users u
     JOIN match_players mp ON mp.user_id = u.id
     SET u.total_losses = u.total_losses + 1
     WHERE mp.match_id = :match AND mp.team_id = :team`,
    { match: matchId, team: loserTeamId }
  );
}

/**
 * Resolve a match as a forfeit: the opponent of `forfeitTeamId` wins and the
 * normal records/ELO updates apply, with forfeit metadata recorded.
 */
export async function forfeitMatch(
  conn: Conn,
  match: { id: number; ladder_id: number; challenger_team_id: number; challenged_team_id: number },
  forfeitTeamId: number,
  type: import("@shared/types.js").ForfeitType
): Promise<{ winnerDelta: number; loserDelta: number }> {
  const winnerTeamId =
    forfeitTeamId === match.challenger_team_id
      ? match.challenged_team_id
      : match.challenger_team_id;
  await conn.query(
    `UPDATE matches SET forfeit_type = :type, forfeit_team_id = :team WHERE id = :id`,
    { type, team: forfeitTeamId, id: match.id }
  );
  const result = await finalizeMatch(conn, match, winnerTeamId, forfeitTeamId);
  await notifyTeam(forfeitTeamId, "match_forfeited", { match_id: match.id, forfeited: true }, undefined, conn);
  await notifyTeam(winnerTeamId, "match_forfeited", { match_id: match.id, forfeited: false }, undefined, conn);
  return result;
}

/** Recompute dense ranks for a ladder ordered by rating desc. */
export async function recomputeRanks(
  conn: import("mysql2/promise").PoolConnection,
  ladderId: number
): Promise<void> {
  await conn.query(`SET @r := 0`);
  await conn.query(
    `UPDATE ladder_teams lt
     JOIN (
       SELECT team_id, (@r := @r + 1) AS new_rank
       FROM ladder_teams
       WHERE ladder_id = :ladder
       ORDER BY rating DESC, wins DESC, joined_at ASC
     ) ranked ON ranked.team_id = lt.team_id
     SET lt.\`rank\` = ranked.new_rank
     WHERE lt.ladder_id = :ladder`,
    { ladder: ladderId }
  );
}
