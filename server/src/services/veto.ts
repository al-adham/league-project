import type { RowDataPacket } from "mysql2";
import { query, queryOne, withTransaction } from "../db/pool.js";
import { badRequest, notFound } from "../util/http.js";
import { notifyTeam } from "./notifications.js";

const PICK_SECONDS = 60;

interface MatchVetoRow extends RowDataPacket {
  id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  best_of: number;
  status: string;
  veto_state: "none" | "in_progress" | "complete";
  veto_turn_team_id: number | null;
  map_pool: string[] | null;
  map_set: string[] | null;
}

/** Pure: maps still live = pool minus banned names (case-insensitive). */
export function remainingMaps(pool: string[], banned: string[]): string[] {
  const bannedSet = new Set(banned.map((m) => m.toLowerCase()));
  return pool.filter((m) => !bannedSet.has(m.toLowerCase()));
}

async function loadMatch(matchId: number): Promise<MatchVetoRow> {
  const row = await queryOne<MatchVetoRow>(
    `SELECT m.id, m.challenger_team_id, m.challenged_team_id, m.best_of, m.status,
            m.veto_state, m.veto_turn_team_id, m.map_set, l.map_pool
     FROM matches m JOIN ladders l ON l.id = m.ladder_id
     WHERE m.id = :id`,
    { id: matchId }
  );
  if (!row) throw notFound("Match not found");
  return row;
}

/**
 * Begin a veto when a best-of-3+ match is accepted and the ladder has a map
 * pool. Idempotent: only starts from the 'none' state. Challenger bans first.
 */
export async function startVeto(matchId: number): Promise<void> {
  const match = await loadMatch(matchId);
  if (match.veto_state !== "none") return;
  if (match.best_of < 2) return;
  const pool = match.map_pool ?? [];
  if (pool.length <= match.best_of) return; // nothing to veto

  await query(
    `UPDATE matches
     SET veto_state = 'in_progress', veto_turn_team_id = :turn,
         veto_deadline = (NOW() + INTERVAL ${PICK_SECONDS} SECOND)
     WHERE id = :id`,
    { turn: match.challenger_team_id, id: matchId }
  );
  await notifyTeam(match.challenger_team_id, "veto_your_turn", { match_id: matchId });
}

export interface VetoView {
  state: "none" | "in_progress" | "complete";
  turn_team_id: number | null;
  pool: string[];
  banned: { map_name: string; team_id: number; veto_order: number }[];
  remaining: string[];
  map_set: string[] | null;
  required: number;
}

export async function getVetoView(matchId: number): Promise<VetoView> {
  const match = await loadMatch(matchId);
  const pool = match.map_pool ?? [];
  const logs = await query<RowDataPacket>(
    `SELECT map_name, team_id, veto_order FROM map_veto_logs
     WHERE match_id = :id ORDER BY veto_order ASC`,
    { id: matchId }
  );
  const banned = logs.map((l) => ({
    map_name: l.map_name as string,
    team_id: l.team_id as number,
    veto_order: l.veto_order as number,
  }));
  return {
    state: match.veto_state,
    turn_team_id: match.veto_turn_team_id,
    pool,
    banned,
    remaining: remainingMaps(pool, banned.map((b) => b.map_name)),
    map_set: match.map_set,
    required: match.best_of,
  };
}

/**
 * Record a ban for the team whose turn it is. When the remaining pool reaches
 * the required map count, the veto completes and the match map_set is locked.
 * `byTeamId` is the acting team (resolved from the user by the route).
 */
export async function banMap(
  matchId: number,
  byTeamId: number,
  mapName: string
): Promise<VetoView> {
  await withTransaction(async (conn) => {
    const [rows] = await conn.query<MatchVetoRow[]>(
      `SELECT m.id, m.challenger_team_id, m.challenged_team_id, m.best_of, m.status,
              m.veto_state, m.veto_turn_team_id, m.map_set, l.map_pool
       FROM matches m JOIN ladders l ON l.id = m.ladder_id
       WHERE m.id = :id FOR UPDATE`,
      { id: matchId }
    );
    const match = rows[0];
    if (!match) throw notFound("Match not found");
    if (match.veto_state !== "in_progress") throw badRequest("Veto is not in progress");
    if (match.veto_turn_team_id !== byTeamId) throw badRequest("Not your turn to ban");

    const pool = match.map_pool ?? [];
    const [logRows] = await conn.query<RowDataPacket[]>(
      `SELECT map_name FROM map_veto_logs WHERE match_id = :id`,
      { id: matchId }
    );
    const banned = logRows.map((l) => l.map_name as string);
    const live = remainingMaps(pool, banned);

    if (!live.some((m) => m.toLowerCase() === mapName.toLowerCase()))
      throw badRequest("Map is not available to ban");

    const order = banned.length + 1;
    await conn.query(
      `INSERT INTO map_veto_logs (match_id, team_id, map_name, action, veto_order)
       VALUES (:match, :team, :map, 'ban', :order)`,
      { match: matchId, team: byTeamId, map: mapName, order }
    );

    const nowLive = remainingMaps(pool, [...banned, mapName]);
    const other =
      byTeamId === match.challenger_team_id
        ? match.challenged_team_id
        : match.challenger_team_id;

    if (nowLive.length <= match.best_of) {
      await conn.query(
        `UPDATE matches SET veto_state = 'complete', veto_turn_team_id = NULL,
            veto_deadline = NULL, map_set = :maps WHERE id = :id`,
        { maps: JSON.stringify(nowLive), id: matchId }
      );
    } else {
      await conn.query(
        `UPDATE matches SET veto_turn_team_id = :turn,
            veto_deadline = (NOW() + INTERVAL ${PICK_SECONDS} SECOND) WHERE id = :id`,
        { turn: other, id: matchId }
      );
      await notifyTeam(other, "veto_your_turn", { match_id: matchId }, undefined, conn);
    }
  });
  return getVetoView(matchId);
}

/**
 * Sweep matches whose veto pick timer expired and auto-ban a random live map
 * for the team on the clock. Called by the scheduler.
 */
export async function autoAdvanceExpiredVetos(): Promise<number> {
  const due = await query<RowDataPacket>(
    `SELECT id, veto_turn_team_id FROM matches
     WHERE veto_state = 'in_progress' AND veto_deadline IS NOT NULL
       AND veto_deadline <= NOW()`
  );
  let advanced = 0;
  for (const m of due) {
    const view = await getVetoView(m.id as number);
    if (view.remaining.length === 0) continue;
    const pick = view.remaining[Math.floor(Math.random() * view.remaining.length)];
    try {
      await banMap(m.id as number, m.veto_turn_team_id as number, pick);
      advanced++;
    } catch {
      // race with a manual ban — ignore
    }
  }
  return advanced;
}
