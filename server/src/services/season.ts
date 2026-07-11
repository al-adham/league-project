import type { RowDataPacket } from "mysql2";
import { query, queryOne, withTransaction } from "../db/pool.js";
import type { Season } from "@shared/types.js";

interface SeasonRow extends RowDataPacket, Season {}

/** The single currently-active season, or null if none is active. */
export async function getActiveSeason(): Promise<SeasonRow | null> {
  return queryOne<SeasonRow>(
    `SELECT * FROM seasons WHERE is_active = TRUE ORDER BY starts_at DESC LIMIT 1`
  );
}

/** Active-season id or null — convenience for binding new enrollments. */
export async function getActiveSeasonId(): Promise<number | null> {
  const s = await getActiveSeason();
  return s?.id ?? null;
}

/**
 * True when the active season's roster_lock_at has passed. During lock, teams
 * enrolled in active ladders cannot change their roster (see assertRosterUnlocked).
 */
export async function isRosterLocked(): Promise<boolean> {
  const season = await getActiveSeason();
  if (!season || !season.roster_lock_at) return false;
  return new Date(season.roster_lock_at).getTime() <= Date.now();
}

/**
 * Whether a specific team is roster-locked: the active season is locked AND the
 * team is enrolled in at least one active ladder for that season.
 */
export async function isTeamRosterLocked(teamId: number): Promise<boolean> {
  if (!(await isRosterLocked())) return false;
  const season = await getActiveSeason();
  const row = await queryOne<RowDataPacket>(
    `SELECT 1 FROM ladder_teams lt
     JOIN ladders l ON l.id = lt.ladder_id
     WHERE lt.team_id = :team AND l.is_active = TRUE
       AND (lt.season_id = :season OR lt.season_id IS NULL)
     LIMIT 1`,
    { team: teamId, season: season!.id }
  );
  return !!row;
}

export interface EnrollmentSnapshot {
  ladder_id: number;
  team_id: number;
  wins: number;
  losses: number;
  rating: number;
}

/**
 * Assign per-ladder final ranks (1 = best) ordered by rating desc, then wins
 * desc. Pure so it can be unit-tested without a database. Returns each
 * enrollment with a `final_rank`.
 */
export function assignFinalRanks(
  enrollments: EnrollmentSnapshot[]
): (EnrollmentSnapshot & { final_rank: number })[] {
  const byLadder = new Map<number, EnrollmentSnapshot[]>();
  for (const e of enrollments) {
    const list = byLadder.get(e.ladder_id) ?? [];
    list.push(e);
    byLadder.set(e.ladder_id, list);
  }
  const out: (EnrollmentSnapshot & { final_rank: number })[] = [];
  for (const list of byLadder.values()) {
    list
      .slice()
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
      .forEach((e, i) => out.push({ ...e, final_rank: i + 1 }));
  }
  return out;
}

/**
 * End a season: snapshot every active-ladder enrollment into season_records
 * (with final_rank), then reset ladder_teams for the next season. All-time
 * records on `teams` are untouched. Idempotent-safe via upsert.
 */
export async function endSeason(seasonId: number): Promise<{ snapshotted: number }> {
  return withTransaction(async (conn) => {
    const [seasonRows] = await conn.query<SeasonRow[]>(
      `SELECT * FROM seasons WHERE id = :id FOR UPDATE`,
      { id: seasonId }
    );
    const season = seasonRows[0];
    if (!season) throw new Error(`Season ${seasonId} not found`);

    // Snapshot current standings (ladder_teams == the active/current season).
    const [rawEnrollments] = await conn.query<RowDataPacket[]>(
      `SELECT ladder_id, team_id, wins, losses, rating FROM ladder_teams`
    );
    const enrollments = assignFinalRanks(rawEnrollments as EnrollmentSnapshot[]);

    for (const e of enrollments) {
      await conn.query(
        `INSERT INTO season_records
           (season_id, ladder_id, team_id, wins, losses, rating, peak_rating, final_rank)
         VALUES (:season, :ladder, :team, :wins, :losses, :rating, :rating, :rank)
         ON DUPLICATE KEY UPDATE
           wins = VALUES(wins), losses = VALUES(losses), rating = VALUES(rating),
           peak_rating = GREATEST(peak_rating, VALUES(rating)),
           final_rank = VALUES(final_rank)`,
        {
          season: seasonId,
          ladder: e.ladder_id,
          team: e.team_id,
          wins: e.wins,
          losses: e.losses,
          rating: e.rating,
          rank: e.final_rank,
        }
      );
    }

    // Reset live standings for the next season.
    await conn.query(
      `UPDATE ladder_teams SET rating = 1000, wins = 0, losses = 0, last_delta = 0`
    );
    await conn.query(`UPDATE seasons SET is_active = FALSE WHERE id = :id`, { id: seasonId });

    return { snapshotted: enrollments.length };
  });
}

/**
 * Activate a season, deactivating any other active season and binding all
 * current enrollments to it. Used when admin starts a new season.
 */
export async function activateSeason(seasonId: number): Promise<void> {
  await withTransaction(async (conn) => {
    await conn.query(`UPDATE seasons SET is_active = FALSE WHERE is_active = TRUE`);
    await conn.query(`UPDATE seasons SET is_active = TRUE WHERE id = :id`, { id: seasonId });
    await conn.query(`UPDATE ladder_teams SET season_id = :id WHERE season_id IS NULL`, {
      id: seasonId,
    });
  });
}

/** List seasons newest-first for the archive page. */
export async function listSeasons(): Promise<SeasonRow[]> {
  return query<SeasonRow>(`SELECT * FROM seasons ORDER BY starts_at DESC`);
}
