import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { queryOne, withTransaction } from "../db/pool.js";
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

    // A new window stacks onto any time still left instead of discarding it.
    const extend = `double_xp_until =
      (GREATEST(COALESCE(double_xp_until, NOW()), NOW()) + INTERVAL 24 HOUR)`;

    if (premium) {
      // The free monthly claim is recorded as a zero-amount ledger row, so
      // "used this month" is derived from the calendar instead of a flag that a
      // scheduler has to reset (the old reset re-ran every tick on the 1st,
      // handing out unlimited free activations that day). The user row lock
      // serialises concurrent claims.
      const claimedFree = await withTransaction(async (conn) => {
        await conn.query(`SELECT id FROM users WHERE id = :u FOR UPDATE`, { u: userId });
        const [used] = await conn.query<RowDataPacket[]>(
          `SELECT 1 FROM credit_transactions
           WHERE user_id = :u AND type = 'double_xp' AND amount = 0
             AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
           LIMIT 1`,
          { u: userId }
        );
        if (used.length) return false;
        await conn.query(
          `UPDATE users SET ${extend}, premium_double_xp_used = TRUE WHERE id = :u`,
          { u: userId }
        );
        await conn.query(
          `INSERT INTO credit_transactions (user_id, amount, type, note)
           VALUES (:u, 0, 'double_xp', 'Premium monthly free 24h double XP')`,
          { u: userId }
        );
        return true;
      });
      if (claimedFree) {
        res.json({ ok: true, method: "premium_free" });
        return;
      }
    }

    await withTransaction(async (conn) => {
      await spendCredits(userId, COSTS.double_xp, "double_xp", "Activate 24h double XP", conn);
      await conn.query(`UPDATE users SET ${extend} WHERE id = :u`, { u: userId });
    });
    res.json({ ok: true, method: "credits", spent: COSTS.double_xp });
  })
);

export default router;
