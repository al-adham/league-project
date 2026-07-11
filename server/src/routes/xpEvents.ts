import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { execute, queryOne } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../util/http.js";
import { isPremium } from "../services/premium.js";
import { spendCredits, COSTS } from "../services/credits.js";
import type { XpEvent } from "@shared/types.js";

const router = Router();

interface XpEventRow extends RowDataPacket, XpEvent {}

// Public: the currently-active site-wide event (drives the banner).
router.get(
  "/active",
  asyncHandler(async (_req, res) => {
    const event = await queryOne<XpEventRow>(
      `SELECT * FROM xp_events
       WHERE starts_at <= NOW() AND ends_at >= NOW() AND is_site_wide = TRUE
       ORDER BY multiplier DESC LIMIT 1`
    );
    res.json({ active: !!event, event: event ?? null, ends_at: event?.ends_at ?? null });
  })
);

// Activate a personal 24h double-XP window. Premium gets one free per calendar
// month; otherwise it costs credits.
router.post(
  "/double-xp",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const premium = await isPremium(userId);
    const used = await queryOne<RowDataPacket>(
      `SELECT premium_double_xp_used FROM users WHERE id = :u`,
      { u: userId }
    );
    const freeAvailable = premium && !used?.premium_double_xp_used;

    if (freeAvailable) {
      await execute(
        `UPDATE users SET double_xp_until = (NOW() + INTERVAL 24 HOUR),
            premium_double_xp_used = TRUE WHERE id = :u`,
        { u: userId }
      );
      res.json({ ok: true, method: "premium_free" });
    } else {
      await spendCredits(userId, COSTS.double_xp, "double_xp", "Activate 24h double XP");
      await execute(
        `UPDATE users SET double_xp_until = (NOW() + INTERVAL 24 HOUR) WHERE id = :u`,
        { u: userId }
      );
      res.json({ ok: true, method: "credits", spent: COSTS.double_xp });
    }
  })
);

export default router;
