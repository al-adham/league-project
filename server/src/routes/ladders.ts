import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { query, queryOne, withTransaction } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest, conflict, forbidden, notFound } from "../util/http.js";
import { hasTeamRole } from "../services/teams.js";
import { recomputeRanks } from "../services/matchResolution.js";
import { getActiveSeason } from "../services/season.js";
import type { Ladder, LadderStanding } from "@shared/types.js";

const router = Router();

interface LadderRow extends RowDataPacket, Ladder {}
interface StandingRow extends RowDataPacket, LadderStanding {}

// Shared standings SELECT for a ladder, ordered best-first.
// Append a LIMIT (and optional OFFSET) clause to use it.
const STANDINGS_SELECT = `
  SELECT lt.ladder_id, lt.team_id, lt.\`rank\`, lt.wins, lt.losses, lt.rating,
         lt.last_delta AS trend, lt.joined_at,
         t.name AS team_name, t.tag AS team_tag, t.logo_url
  FROM ladder_teams lt JOIN teams t ON t.id = lt.team_id
  WHERE lt.ladder_id = :id
  ORDER BY lt.rating DESC, lt.wins DESC`;

// Standings for a finalized (past) season, sourced from season_records.
const SEASON_STANDINGS_SELECT = `
  SELECT sr.ladder_id, sr.team_id, sr.final_rank AS \`rank\`, sr.wins, sr.losses, sr.rating,
         0 AS trend, NULL AS joined_at,
         t.name AS team_name, t.tag AS team_tag, t.logo_url
  FROM season_records sr JOIN teams t ON t.id = sr.team_id
  WHERE sr.ladder_id = :id AND sr.season_id = :season
  ORDER BY sr.final_rank ASC, sr.rating DESC`;

/**
 * Resolve which standings source to use for a requested season. Returns the
 * SELECT plus params. The active season (or no season requested) uses the live
 * ladder_teams table; a past season uses its season_records snapshot.
 */
async function standingsQuery(
  ladderId: number,
  seasonIdParam: unknown
): Promise<{ sql: string; params: Record<string, unknown> }> {
  const requested = seasonIdParam ? Number(seasonIdParam) : null;
  const active = await getActiveSeason();
  const isPast = requested !== null && requested !== (active?.id ?? null);
  if (isPast) {
    return { sql: SEASON_STANDINGS_SELECT, params: { id: ladderId, season: requested } };
  }
  return { sql: STANDINGS_SELECT, params: { id: ladderId } };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { game, mode, platform, region } = req.query;
    const ladders = await query<LadderRow>(
      `SELECT l.*, COUNT(lt.team_id) AS team_count
       FROM ladders l
       LEFT JOIN ladder_teams lt ON lt.ladder_id = l.id
       WHERE l.is_active = TRUE
         AND (:game IS NULL OR l.game = :game)
         AND (:mode IS NULL OR l.mode = :mode)
         AND (:platform IS NULL OR l.platform = :platform)
         AND (:region IS NULL OR l.region = :region)
       GROUP BY l.id
       ORDER BY team_count DESC, l.created_at DESC`,
      {
        game: (game as string) ?? null,
        mode: (mode as string) ?? null,
        platform: (platform as string) ?? null,
        region: (region as string) ?? null,
      }
    );
    res.json(ladders);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const ladder = await queryOne<LadderRow>(`SELECT * FROM ladders WHERE id = :id`, { id });
    if (!ladder) throw notFound("Ladder not found");
    const standings = await query<StandingRow>(
      `${STANDINGS_SELECT} LIMIT 50`,
      { id }
    );
    res.json({ ...ladder, standings });
  })
);

router.get(
  "/:id/standings",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Number(req.query.limit) || 50);
    const offset = (page - 1) * limit;
    const { sql, params } = await standingsQuery(id, req.query.season_id);
    const standings = await query<StandingRow>(`${sql} LIMIT :limit OFFSET :offset`, {
      ...params,
      limit,
      offset,
    });
    res.json({ page, limit, standings });
  })
);

const joinSchema = z.object({ team_id: z.number().int().positive() });

router.post(
  "/:id/join",
  authMiddleware,
  validateBody(joinSchema),
  asyncHandler(async (req, res) => {
    const ladderId = Number(req.params.id);
    const { team_id } = req.body;
    if (!(await hasTeamRole(team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain of the team");

    const ladder = await queryOne<LadderRow>(
      `SELECT id FROM ladders WHERE id = :id AND is_active = TRUE`,
      { id: ladderId }
    );
    if (!ladder) throw notFound("Ladder not found or inactive");

    const existing = await queryOne<RowDataPacket>(
      `SELECT 1 FROM ladder_teams WHERE ladder_id = :ladder AND team_id = :team`,
      { ladder: ladderId, team: team_id }
    );
    if (existing) throw conflict("Team already enrolled");

    const active = await getActiveSeason();
    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO ladder_teams (ladder_id, team_id, season_id) VALUES (:ladder, :team, :season)`,
        { ladder: ladderId, team: team_id, season: active?.id ?? null }
      );
      await recomputeRanks(conn, ladderId);
    });
    res.status(201).json({ ok: true });
  })
);

router.delete(
  "/:id/leave",
  authMiddleware,
  validateBody(joinSchema),
  asyncHandler(async (req, res) => {
    const ladderId = Number(req.params.id);
    const { team_id } = req.body;
    if (!(await hasTeamRole(team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain of the team");

    const active = await queryOne<RowDataPacket>(
      `SELECT 1 FROM matches
       WHERE ladder_id = :ladder
         AND (challenger_team_id = :team OR challenged_team_id = :team)
         AND status IN ('pending','accepted','in_progress','awaiting_results','disputed')`,
      { ladder: ladderId, team: team_id }
    );
    if (active) throw badRequest("Resolve active matches before leaving the ladder");

    await withTransaction(async (conn) => {
      await conn.query(
        `DELETE FROM ladder_teams WHERE ladder_id = :ladder AND team_id = :team`,
        { ladder: ladderId, team: team_id }
      );
      // Close the rank gap the removed team left behind.
      await recomputeRanks(conn, ladderId);
    });
    res.json({ ok: true });
  })
);

export default router;
