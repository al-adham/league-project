import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { query } from "../db/pool.js";
import { asyncHandler } from "../util/http.js";
import { getActiveSeason } from "../services/season.js";
import { listPotw, topPlayersThisWeek } from "../services/potw.js";
import type { LeaderboardRow } from "@shared/types.js";

const router = Router();

interface Row extends RowDataPacket {
  user_id?: number;
  team_id?: number;
  name: string;
  tag?: string;
  value: number;
  secondary?: number | string | null;
}

const PAGE_SIZE = 100;

/**
 * Sort order for rating leaderboards (LP-15 AC3): rating first, then more wins,
 * then more matches played. Team id last so equal rows keep the same order
 * across pages instead of shuffling.
 */
export function ratingOrderBy(alias: string): string {
  return `${alias}.rating DESC, ${alias}.wins DESC, (${alias}.wins + ${alias}.losses) DESC, ${alias}.team_id ASC`;
}

// GET /api/leaderboards?tab=wins|rating|xp|matches&season_id=&page=
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const tab = (req.query.tab as string) ?? "wins";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = PAGE_SIZE;
    const offset = (page - 1) * PAGE_SIZE;
    const seasonId = req.query.season_id ? Number(req.query.season_id) : null;

    let rows: Row[] = [];
    if (tab === "wins") {
      rows = await query<Row>(
        `SELECT id AS team_id, name, tag, wins AS value, losses AS secondary
         FROM teams ORDER BY wins DESC, rating DESC LIMIT :limit OFFSET :offset`,
        { limit, offset }
      );
    } else if (tab === "rating") {
      const active = await getActiveSeason();
      const usePast = seasonId !== null && seasonId !== (active?.id ?? null);
      rows = usePast
        ? await query<Row>(
            `SELECT t.id AS team_id, t.name, t.tag, sr.rating AS value, sr.wins AS secondary
             FROM season_records sr JOIN teams t ON t.id = sr.team_id
             WHERE sr.season_id = :season
             ORDER BY ${ratingOrderBy("sr")} LIMIT :limit OFFSET :offset`,
            { season: seasonId, limit, offset }
          )
        : await query<Row>(
            `SELECT t.id AS team_id, t.name, t.tag, lt.rating AS value, lt.wins AS secondary
             FROM ladder_teams lt JOIN teams t ON t.id = lt.team_id
             ORDER BY ${ratingOrderBy("lt")} LIMIT :limit OFFSET :offset`,
            { limit, offset }
          );
    } else if (tab === "xp") {
      rows = await query<Row>(
        `SELECT id AS user_id, username AS name, xp AS value, total_wins AS secondary
         FROM users ORDER BY xp DESC LIMIT :limit OFFSET :offset`,
        { limit, offset }
      );
    } else if (tab === "matches") {
      rows = await query<Row>(
        `SELECT t.id AS team_id, t.name, t.tag, COUNT(m.id) AS value, NULL AS secondary
         FROM teams t
         LEFT JOIN matches m
           ON (m.challenger_team_id = t.id OR m.challenged_team_id = t.id)
          AND m.status = 'completed'
         GROUP BY t.id, t.name, t.tag
         ORDER BY value DESC LIMIT :limit OFFSET :offset`,
        { limit, offset }
      );
    }

    const ranked: LeaderboardRow[] = rows.map((r, i) => ({
      rank: offset + i + 1,
      user_id: r.user_id,
      team_id: r.team_id,
      name: r.name,
      tag: r.tag,
      value: Number(r.value),
      secondary: r.secondary ?? null,
    }));

    res.json({ tab, page, rows: ranked });
  })
);

router.get(
  "/player-of-the-week",
  asyncHandler(async (_req, res) => {
    res.json(await listPotw());
  })
);

// Live top-3 standings for the week in progress (not yet awarded).
router.get(
  "/player-of-the-week/current",
  asyncHandler(async (_req, res) => {
    res.json(await topPlayersThisWeek(3));
  })
);

export default router;
