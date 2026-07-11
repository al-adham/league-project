import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne } from "../db/pool.js";
import { awardTrophy } from "./trophies.js";
import { awardXp } from "./xp.js";
import { notify } from "./notifications.js";

const POTW_XP_BONUS = 100;

/** Monday (UTC) of the current week as YYYY-MM-DD. */
export function currentWeekStart(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay(); // 0=Sun
  const diff = (day + 6) % 7; // days since Monday
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

/**
 * Compute and persist Player of the Week: the player with the most wins in the
 * last 7 days (by match_players on completed matches). Idempotent per week.
 */
export async function runPlayerOfWeek(): Promise<{ week_start: string; user_id: number } | null> {
  const weekStart = currentWeekStart();
  const existing = await queryOne<RowDataPacket>(
    `SELECT id FROM potw_awards WHERE week_start = :w`,
    { w: weekStart }
  );
  if (existing) return null; // already awarded this week

  const top = await queryOne<RowDataPacket>(
    `SELECT mp.user_id, COUNT(*) AS wins
     FROM match_players mp
     JOIN matches m ON m.id = mp.match_id
     WHERE m.status = 'completed'
       AND m.completed_at >= (NOW() - INTERVAL 7 DAY)
       AND ( (m.forfeit_team_id IS NULL AND mp.team_id = COALESCE(
               (SELECT d.resolved_winner_team_id FROM disputes d
                WHERE d.match_id = m.id AND d.resolved_winner_team_id IS NOT NULL
                ORDER BY d.id DESC LIMIT 1),
               (SELECT winner_team_id FROM match_results r
                WHERE r.match_id = m.id LIMIT 1)))
          OR (m.forfeit_team_id IS NOT NULL AND mp.team_id <> m.forfeit_team_id) )
     GROUP BY mp.user_id
     ORDER BY wins DESC
     LIMIT 1`
  );
  if (!top) return null;

  await execute(
    `INSERT INTO potw_awards (user_id, week_start, stat_wins) VALUES (:u, :w, :wins)`,
    { u: top.user_id, w: weekStart, wins: top.wins }
  );
  await awardTrophy(top.user_id as number, "potw", `Player of the Week — ${weekStart}`);
  await awardXp(top.user_id as number, POTW_XP_BONUS);
  await notify(top.user_id as number, "match_completed", { potw: true, week_start: weekStart });
  return { week_start: weekStart, user_id: top.user_id as number };
}

/** Current + past POTW winners for the leaderboard page. */
export async function listPotw(): Promise<RowDataPacket[]> {
  return query<RowDataPacket>(
    `SELECT p.*, u.username, u.gamertag
     FROM potw_awards p JOIN users u ON u.id = p.user_id
     ORDER BY p.week_start DESC LIMIT 52`
  );
}

/**
 * Live top-N players by wins over the last 7 days — the running standings for
 * the week in progress. Read-only; the persisted weekly award (trophy/XP)
 * stays with runPlayerOfWeek().
 */
export async function topPlayersThisWeek(n = 3): Promise<RowDataPacket[]> {
  return query<RowDataPacket>(
    `SELECT mp.user_id, u.username, u.gamertag, u.avatar_url, COUNT(*) AS wins
     FROM match_players mp
     JOIN matches m ON m.id = mp.match_id
     JOIN users u ON u.id = mp.user_id
     WHERE m.status = 'completed'
       AND m.completed_at >= (NOW() - INTERVAL 7 DAY)
       AND ( (m.forfeit_team_id IS NULL AND mp.team_id = COALESCE(
               (SELECT d.resolved_winner_team_id FROM disputes d
                WHERE d.match_id = m.id AND d.resolved_winner_team_id IS NOT NULL
                ORDER BY d.id DESC LIMIT 1),
               (SELECT winner_team_id FROM match_results r
                WHERE r.match_id = m.id LIMIT 1)))
          OR (m.forfeit_team_id IS NOT NULL AND mp.team_id <> m.forfeit_team_id) )
     GROUP BY mp.user_id, u.username, u.gamertag, u.avatar_url
     ORDER BY wins DESC, mp.user_id ASC
     LIMIT :n`,
    { n: Math.max(1, Math.min(10, Math.floor(n))) }
  );
}
