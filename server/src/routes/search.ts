import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { query } from "../db/pool.js";
import { asyncHandler } from "../util/http.js";

const router = Router();

// Global search: teams by name/tag, users by username. GET /api/search?q=
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const raw = ((req.query.q as string) ?? "").trim();
    if (raw.length < 2) return res.json({ teams: [], users: [] });
    const q = `%${raw}%`;

    const [teams, users] = await Promise.all([
      query<RowDataPacket>(
        `SELECT id, name, tag, rating, wins, losses FROM teams
         WHERE name LIKE :q OR tag LIKE :q
         ORDER BY rating DESC LIMIT 10`,
        { q }
      ),
      query<RowDataPacket>(
        `SELECT id, username, gamertag, xp FROM users
         WHERE username LIKE :q
         ORDER BY xp DESC LIMIT 10`,
        { q }
      ),
    ]);
    res.json({ teams, users });
  })
);

export default router;
