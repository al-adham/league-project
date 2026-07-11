import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { query } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../util/http.js";
import { markAllRead, markRead } from "../services/notifications.js";
import type { Notification } from "@shared/types.js";

const router = Router();

interface NotificationRow extends RowDataPacket, Notification {}

router.get(
  "/",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const rows = await query<NotificationRow>(
      `SELECT * FROM notifications
       WHERE user_id = :uid
       ORDER BY is_read ASC, created_at DESC
       LIMIT 50`,
      { uid: req.user!.sub }
    );
    const unread = rows.filter((r) => !r.is_read).length;
    res.json({ unread, notifications: rows });
  })
);

router.post(
  "/read/:id",
  authMiddleware,
  asyncHandler(async (req, res) => {
    await markRead(Number(req.params.id), req.user!.sub);
    res.json({ ok: true });
  })
);

router.post(
  "/read-all",
  authMiddleware,
  asyncHandler(async (req, res) => {
    await markAllRead(req.user!.sub);
    res.json({ ok: true });
  })
);

export default router;
