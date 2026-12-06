import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../db/pool.js";
import { getMemberRole } from "./teams.js";

interface Sides {
  challenger_team_id: number;
  challenged_team_id: number;
}

/** The other team in a match. */
export function opponentOf(match: Sides, teamId: number): number {
  return teamId === match.challenger_team_id
    ? match.challenged_team_id
    : match.challenger_team_id;
}

/** The match team `userId` belongs to (challenger checked first), or null. */
export async function userTeamInMatch(match: Sides, userId: number): Promise<number | null> {
  if (await getMemberRole(match.challenger_team_id, userId)) return match.challenger_team_id;
  if (await getMemberRole(match.challenged_team_id, userId)) return match.challenged_team_id;
  return null;
}

/** Whether a team has a live (in progress / awaiting results / disputed) match on a ladder. */
export async function hasActiveMatch(
  ladderId: number,
  teamId: number,
  conn?: PoolConnection
): Promise<boolean> {
  const [rows] = await (conn ?? pool).query<RowDataPacket[]>(
    `SELECT 1 FROM matches
     WHERE ladder_id = :ladder AND status IN ('in_progress','awaiting_results','disputed')
       AND (challenger_team_id = :team OR challenged_team_id = :team) LIMIT 1`,
    { ladder: ladderId, team: teamId }
  );
  return rows.length > 0;
}
