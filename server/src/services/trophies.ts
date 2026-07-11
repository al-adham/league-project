import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool, query } from "../db/pool.js";
import { notify } from "./notifications.js";

/**
 * Award a trophy (by code) to a user if they don't already have it. Returns
 * true when newly awarded. Safe to call repeatedly.
 */
export async function awardTrophy(
  userId: number,
  code: string,
  context: string,
  conn?: PoolConnection
): Promise<boolean> {
  const runner = conn ?? pool;
  const [trophyRows] = await runner.query<RowDataPacket[]>(
    `SELECT id FROM trophies WHERE code = :code`,
    { code }
  );
  const trophyId = trophyRows[0]?.id;
  if (!trophyId) return false;

  const [existing] = await runner.query<RowDataPacket[]>(
    `SELECT 1 FROM user_trophies WHERE user_id = :u AND trophy_id = :t`,
    { u: userId, t: trophyId }
  );
  if (existing.length > 0) return false;

  await runner.query(
    `INSERT INTO user_trophies (user_id, trophy_id, earned_context) VALUES (:u, :t, :ctx)`,
    { u: userId, t: trophyId, ctx: context }
  );
  await notify(userId, "match_completed", { trophy: code, context }, conn);
  return true;
}

/**
 * After a completed match, check career-total milestone trophies for the
 * participants (e.g. 100 wins). Uses the lineup recorded in match_players.
 */
export async function checkMilestoneTrophies(
  conn: PoolConnection,
  matchId: number
): Promise<void> {
  const [players] = await conn.query<RowDataPacket[]>(
    `SELECT mp.user_id, u.total_wins
     FROM match_players mp JOIN users u ON u.id = mp.user_id
     WHERE mp.match_id = :m`,
    { m: matchId }
  );
  for (const p of players) {
    if ((p.total_wins as number) >= 100)
      await awardTrophy(p.user_id as number, "wins_100", "100 career wins", conn);
  }
}

/**
 * Award season placement trophies from a season's finalized records.
 * Rank 1 -> gold, rank 2 -> silver(runner-up). Called by endSeason follow-up
 * or admin tooling.
 */
export async function awardSeasonPlacements(seasonId: number): Promise<number> {
  const records = await query<RowDataPacket>(
    `SELECT sr.team_id, sr.final_rank, sr.ladder_id, t.name AS team_name, l.name AS ladder_name,
            s.name AS season_name
     FROM season_records sr
     JOIN teams t ON t.id = sr.team_id
     JOIN ladders l ON l.id = sr.ladder_id
     JOIN seasons s ON s.id = sr.season_id
     WHERE sr.season_id = :s AND sr.final_rank IN (1, 2)`,
    { s: seasonId }
  );
  let awarded = 0;
  for (const r of records) {
    // Award to every member of the placing team.
    const members = await query<RowDataPacket>(
      `SELECT user_id FROM team_members WHERE team_id = :t`,
      { t: r.team_id }
    );
    const code = r.final_rank === 1 ? "season_first" : "season_second";
    const ctx = `${r.final_rank === 1 ? "1st" : "2nd"} Place — ${r.ladder_name} ${r.season_name}`;
    for (const m of members) {
      if (await awardTrophy(m.user_id as number, code, ctx)) awarded++;
    }
  }
  return awarded;
}
