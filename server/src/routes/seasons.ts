import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { query } from "../db/pool.js";
import { asyncHandler } from "../util/http.js";
import { getActiveSeason, isRosterLocked, listSeasons } from "../services/season.js";
import type { SeasonRecord } from "@shared/types.js";

const router = Router();

interface SeasonRecordRow extends RowDataPacket, SeasonRecord {}

// Active season + whether its roster lock is in effect (drives the global banner).
router.get(
  "/active",
  asyncHandler(async (_req, res) => {
    const season = await getActiveSeason();
    res.json({ season, roster_locked: await isRosterLocked() });
  })
);

// Archive list of all seasons, newest first.
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await listSeasons());
  })
);

// Finalized records for a past season, optionally filtered by ladder.
router.get(
  "/:id/records",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const ladderId = req.query.ladder_id ? Number(req.query.ladder_id) : null;
    const records = await query<SeasonRecordRow>(
      `SELECT sr.*, t.name AS team_name, t.tag AS team_tag, t.logo_url,
              l.name AS ladder_name
       FROM season_records sr
       JOIN teams t ON t.id = sr.team_id
       JOIN ladders l ON l.id = sr.ladder_id
       WHERE sr.season_id = :id AND (:ladder IS NULL OR sr.ladder_id = :ladder)
       ORDER BY sr.ladder_id, sr.final_rank ASC, sr.rating DESC`,
      { id, ladder: ladderId }
    );
    res.json(records);
  })
);

export default router;
