import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { queryOne } from "../db/pool.js";
import { asyncHandler } from "../util/http.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const row = await queryOne<RowDataPacket>(
      `SELECT
        (SELECT COUNT(*) FROM matches WHERE status = 'completed') AS matches_played,
        (SELECT COUNT(*) FROM teams) AS teams_registered,
        (SELECT COUNT(*) FROM ladders WHERE is_active = TRUE) AS active_ladders`
    );
    res.json(row);
  })
);

export default router;
