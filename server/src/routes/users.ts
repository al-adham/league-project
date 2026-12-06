import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne, withTransaction } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest, forbidden, notFound } from "../util/http.js";
import { httpUrl } from "../util/zod.js";
import { getUserRank } from "../services/xp.js";
import { isPremium } from "../services/premium.js";
import { spendCredits, COSTS } from "../services/credits.js";
import { imageUpload, deleteUploadedFile } from "../middleware/upload.js";
import type { Team, User } from "@shared/types.js";

const router = Router();

interface UserRow extends RowDataPacket, User {}
interface TeamRow extends RowDataPacket, Team {}

async function teamsForUser(userId: number): Promise<Team[]> {
  return query<TeamRow>(
    `SELECT t.*, tm.role AS my_role FROM teams t
     JOIN team_members tm ON tm.team_id = t.id
     WHERE tm.user_id = :userId
     ORDER BY t.created_at DESC`,
    { userId }
  );
}

/** Earned trophies (newest first), pinned ones surfaced first. */
async function trophiesForUser(userId: number): Promise<RowDataPacket[]> {
  return query<RowDataPacket>(
    `SELECT ut.id AS user_trophy_id, ut.earned_context, ut.earned_at, ut.is_pinned,
            tr.id, tr.name, tr.description, tr.icon_url, tr.rarity, tr.type, tr.code
     FROM user_trophies ut JOIN trophies tr ON tr.id = ut.trophy_id
     WHERE ut.user_id = :userId
     ORDER BY ut.is_pinned DESC, ut.earned_at DESC`,
    { userId }
  );
}

/** Earned badges, equipped ones first. */
async function badgesForUser(userId: number): Promise<RowDataPacket[]> {
  return query<RowDataPacket>(
    `SELECT b.id, b.name, b.image_url, b.type, b.code, ub.equipped_slot, ub.earned_at
     FROM user_badges ub JOIN badges b ON b.id = ub.badge_id
     WHERE ub.user_id = :userId
     ORDER BY ub.equipped_slot IS NULL, ub.equipped_slot ASC`,
    { userId }
  );
}

async function profileExtras(userId: number, xp: number) {
  const [rank, trophies, badges] = await Promise.all([
    getUserRank(xp),
    trophiesForUser(userId),
    badgesForUser(userId),
  ]);
  return { rank, trophies, badges };
}

/** Load the authenticated user's own profile (includes email/is_admin). */
function loadSelf(id: number): Promise<UserRow | null> {
  return queryOne<UserRow>(
    `SELECT id, username, email, gamertag, avatar_url, header_photo_url, xp, credits,
            total_wins, total_losses, total_disputes, is_admin, created_at
     FROM users WHERE id = :id`,
    { id }
  );
}

router.get(
  "/me",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = req.user!.sub;
    const user = await loadSelf(id);
    if (!user) throw notFound("User not found");
    res.json({
      ...user,
      is_premium: await isPremium(id),
      teams: await teamsForUser(id),
      ...(await profileExtras(id, user.xp)),
    });
  })
);

const patchSchema = z.object({
  gamertag: z.string().max(100).optional(),
  avatar_url: httpUrl(255).optional(),
  header_photo_url: httpUrl(255).optional(),
});

router.patch(
  "/me",
  authMiddleware,
  validateBody(patchSchema),
  asyncHandler(async (req, res) => {
    const id = req.user!.sub;
    const { gamertag, avatar_url, header_photo_url } = req.body;
    await execute(
      `UPDATE users SET
         gamertag = CASE WHEN :gamertag_set THEN NULLIF(TRIM(:gamertag), '') ELSE gamertag END,
         avatar_url = COALESCE(:avatar_url, avatar_url),
         header_photo_url = COALESCE(:header_photo_url, header_photo_url)
       WHERE id = :id`,
      {
        // An empty string clears the gamertag; omitting it leaves it unchanged.
        gamertag_set: gamertag !== undefined ? 1 : 0,
        gamertag: gamertag ?? null,
        avatar_url: avatar_url ?? null,
        header_photo_url: header_photo_url ?? null,
        id,
      }
    );
    res.json(await loadSelf(id));
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const user = await queryOne<UserRow>(
      `SELECT id, username, gamertag, avatar_url, header_photo_url, xp,
              total_wins, total_losses, total_disputes, created_at
       FROM users WHERE id = :id`,
      { id }
    );
    if (!user) throw notFound("User not found");
    res.json({
      ...user,
      teams: await teamsForUser(id),
      ...(await profileExtras(id, user.xp)),
    });
  })
);

const avatarUpload = imageUpload("avatars");
const headerUpload = imageUpload("headers");

router.post(
  "/me/avatar",
  authMiddleware,
  avatarUpload.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest("No file uploaded");
    const id = req.user!.sub;
    const url = `/uploads/avatars/${req.file.filename}`;
    const prev = await queryOne<RowDataPacket>(`SELECT avatar_url FROM users WHERE id = :id`, {
      id,
    });
    await execute(`UPDATE users SET avatar_url = :url WHERE id = :id`, { url, id });
    deleteUploadedFile((prev?.avatar_url as string | null) ?? null);
    res.json(await loadSelf(id));
  })
);

router.post(
  "/me/header-photo",
  authMiddleware,
  headerUpload.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest("No file uploaded");
    const id = req.user!.sub;
    const url = `/uploads/headers/${req.file.filename}`;
    const prev = await queryOne<RowDataPacket>(
      `SELECT header_photo_url FROM users WHERE id = :id`,
      { id }
    );
    await execute(`UPDATE users SET header_photo_url = :url WHERE id = :id`, { url, id });
    deleteUploadedFile((prev?.header_photo_url as string | null) ?? null);
    res.json(await loadSelf(id));
  })
);

// ---- Username change (credits; premium discount; 30-day reservation) ----
const usernameSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_]+$/, "letters, digits, and underscores only"),
});

router.post(
  "/me/username",
  authMiddleware,
  validateBody(usernameSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const next = req.body.username as string;

    const current = await queryOne<UserRow>(`SELECT username FROM users WHERE id = :id`, {
      id: userId,
    });
    if (!current) throw notFound("User not found");
    if (current.username.toLowerCase() === next.toLowerCase())
      throw badRequest("That is already your username");

    // Taken by an active account?
    const taken = await queryOne<RowDataPacket>(
      `SELECT 1 FROM users WHERE username = :n AND id <> :id`,
      { n: next, id: userId }
    );
    if (taken) throw badRequest("That username is taken");

    // Reserved by a recent rename (30-day hold), not by this same user?
    const reserved = await queryOne<RowDataPacket>(
      `SELECT former_user_id FROM username_reservations
       WHERE username = :n AND reserved_until > NOW()`,
      { n: next }
    );
    if (reserved && reserved.former_user_id !== userId)
      throw badRequest("That username is reserved and not yet available");

    const premium = await isPremium(userId);
    const cost = premium ? Math.round(COSTS.username_change / 2) : COSTS.username_change;

    await withTransaction(async (conn) => {
      await spendCredits(userId, cost, "username_change", `Rename to ${next}`, conn);
      // Reserve the OLD username for 30 days so it can't be grabbed immediately.
      await conn.query(
        `INSERT INTO username_reservations (username, former_user_id, reserved_until)
         VALUES (:old, :id, (NOW() + INTERVAL 30 DAY))
         ON DUPLICATE KEY UPDATE former_user_id = VALUES(former_user_id),
           reserved_until = VALUES(reserved_until)`,
        { old: current.username, id: userId }
      );
      // Free the new name's reservation if this user held it.
      await conn.query(`DELETE FROM username_reservations WHERE username = :n`, { n: next });
      await conn.query(`UPDATE users SET username = :n WHERE id = :id`, { n: next, id: userId });
    });
    res.json({ ok: true, username: next, cost });
  })
);

// ---- Trophy pinning (max 3) ----
router.post(
  "/me/trophies/:id/pin",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const utId = Number(req.params.id);
    const owned = await queryOne<RowDataPacket>(
      `SELECT is_pinned FROM user_trophies WHERE id = :id AND user_id = :u`,
      { id: utId, u: userId }
    );
    if (!owned) throw notFound("Trophy not found");

    if (!owned.is_pinned) {
      const count = await queryOne<RowDataPacket>(
        `SELECT COUNT(*) AS c FROM user_trophies WHERE user_id = :u AND is_pinned = TRUE`,
        { u: userId }
      );
      if ((count?.c ?? 0) >= 3) throw badRequest("You can pin at most 3 trophies");
    }
    await execute(
      `UPDATE user_trophies SET is_pinned = NOT is_pinned WHERE id = :id AND user_id = :u`,
      { id: utId, u: userId }
    );
    res.json({ ok: true, pinned: !owned.is_pinned });
  })
);

// ---- Badge equipping (slots 1-5) ----
const equipSchema = z.object({ slot: z.number().int().min(1).max(5).nullable() });
router.post(
  "/me/badges/:id/equip",
  authMiddleware,
  validateBody(equipSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const badgeId = Number(req.params.id);
    const { slot } = req.body;
    const owned = await queryOne<RowDataPacket>(
      `SELECT 1 FROM user_badges WHERE user_id = :u AND badge_id = :b`,
      { u: userId, b: badgeId }
    );
    if (!owned) throw forbidden("You don't own this badge");
    // Free the slot from any other badge first.
    if (slot !== null)
      await execute(
        `UPDATE user_badges SET equipped_slot = NULL WHERE user_id = :u AND equipped_slot = :s`,
        { u: userId, s: slot }
      );
    await execute(
      `UPDATE user_badges SET equipped_slot = :s WHERE user_id = :u AND badge_id = :b`,
      { s: slot, u: userId, b: badgeId }
    );
    res.json({ ok: true });
  })
);

export default router;
