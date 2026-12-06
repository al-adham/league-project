import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne } from "../db/pool.js";
import { authMiddleware, adminMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest, conflict, notFound } from "../util/http.js";
import { resolveDispute } from "../services/disputes.js";
import { activateSeason, endSeason, listSeasons } from "../services/season.js";
import { awardSeasonPlacements } from "../services/trophies.js";

const router = Router();
router.use(authMiddleware, adminMiddleware);

// ---- Disputes ----

router.get(
  "/disputes",
  asyncHandler(async (_req, res) => {
    // Premium disputes first, then oldest.
    const disputes = await query<RowDataPacket>(
      `SELECT d.*, m.ladder_id, m.challenger_team_id, m.challenged_team_id,
              ct.name AS challenger_name, dt.name AS challenged_name
       FROM disputes d
       JOIN matches m ON m.id = d.match_id
       JOIN teams ct ON ct.id = m.challenger_team_id
       JOIN teams dt ON dt.id = m.challenged_team_id
       WHERE d.status != 'resolved'
       ORDER BY (d.priority = 'premium') DESC, d.created_at ASC`
    );
    res.json(disputes);
  })
);

const resolveSchema = z.object({
  winner_team_id: z.number().int().positive(),
  resolution: z.string().min(3).max(2000),
  staff_notes: z.string().max(2000).optional(),
});

router.post(
  "/disputes/:id/resolve",
  validateBody(resolveSchema),
  asyncHandler(async (req, res) => {
    const disputeId = Number(req.params.id);
    const { winner_team_id, resolution, staff_notes } = req.body;
    const dispute = await queryOne<RowDataPacket>(`SELECT * FROM disputes WHERE id = :id`, {
      id: disputeId,
    });
    if (!dispute) throw notFound("Dispute not found");
    if (dispute.status === "resolved") throw conflict("Dispute is already resolved");

    const match = await queryOne<RowDataPacket>(`SELECT * FROM matches WHERE id = :id`, {
      id: dispute.match_id,
    });
    if (!match) throw notFound("Match not found");
    if (![match.challenger_team_id, match.challenged_team_id].includes(winner_team_id))
      throw badRequest("Winner must be one of the two teams");

    if (staff_notes)
      await execute(`UPDATE disputes SET staff_notes = :n WHERE id = :id`, {
        n: staff_notes,
        id: disputeId,
      });
    await resolveDispute(disputeId, winner_team_id, req.user!.sub, resolution);
    res.json({ ok: true });
  })
);

// ---- Ladder management ----

const ladderSchema = z.object({
  name: z.string().min(2).max(100),
  game: z.string().min(2).max(100),
  platform: z.string().min(2).max(50),
  mode: z.string().min(2).max(50),
  format: z.string().max(50).optional(),
  ruleset: z.string().max(5000).optional(),
});

router.post(
  "/ladders",
  validateBody(ladderSchema),
  asyncHandler(async (req, res) => {
    const { name, game, platform, mode, format, ruleset } = req.body;
    const result = await execute(
      `INSERT INTO ladders (name, game, platform, mode, format, ruleset)
       VALUES (:name, :game, :platform, :mode, :format, :ruleset)`,
      { name, game, platform, mode, format: format ?? null, ruleset: ruleset ?? null }
    );
    res.status(201).json({ id: result.insertId });
  })
);

router.post(
  "/ladders/:id/archive",
  asyncHandler(async (req, res) => {
    await execute(`UPDATE ladders SET is_active = FALSE WHERE id = :id`, {
      id: Number(req.params.id),
    });
    res.json({ ok: true });
  })
);

// ---- Season management ----

router.get(
  "/seasons",
  asyncHandler(async (_req, res) => {
    res.json(await listSeasons());
  })
);

const seasonSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/, "slug must be lowercase letters, digits, and dashes"),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  roster_lock_at: z.string().datetime().optional(),
  activate: z.boolean().optional(),
});

router.post(
  "/seasons",
  validateBody(seasonSchema),
  asyncHandler(async (req, res) => {
    const { name, slug, starts_at, ends_at, roster_lock_at, activate } = req.body;
    if (new Date(ends_at).getTime() <= new Date(starts_at).getTime())
      throw badRequest("ends_at must be after starts_at");

    const dup = await queryOne<RowDataPacket>(`SELECT id FROM seasons WHERE slug = :slug`, {
      slug,
    });
    if (dup) throw conflict("A season with that slug already exists");

    const result = await execute(
      `INSERT INTO seasons (name, slug, starts_at, ends_at, roster_lock_at, is_active)
       VALUES (:name, :slug, :starts, :ends, :lock, FALSE)`,
      {
        name,
        slug,
        starts: starts_at,
        ends: ends_at,
        lock: roster_lock_at ?? null,
      }
    );
    if (activate) await activateSeason(result.insertId);
    res.status(201).json({ id: result.insertId });
  })
);

router.post(
  "/seasons/:id/activate",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const season = await queryOne<RowDataPacket>(`SELECT id FROM seasons WHERE id = :id`, { id });
    if (!season) throw notFound("Season not found");
    await activateSeason(id);
    res.json({ ok: true });
  })
);

// Trigger roster lock immediately (set roster_lock_at = now).
router.post(
  "/seasons/:id/lock",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const result = await execute(
      `UPDATE seasons SET roster_lock_at = CURRENT_TIMESTAMP WHERE id = :id`,
      { id }
    );
    if (result.affectedRows === 0) throw notFound("Season not found");
    res.json({ ok: true });
  })
);

// End a season: snapshot standings into season_records and reset live tables.
router.post(
  "/seasons/:id/end",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const season = await queryOne<RowDataPacket>(`SELECT id FROM seasons WHERE id = :id`, { id });
    if (!season) throw notFound("Season not found");
    const { snapshotted } = await endSeason(id);
    const trophies = await awardSeasonPlacements(id);
    res.json({ ok: true, snapshotted, trophies });
  })
);

// ---- XP event management ----

router.get(
  "/events",
  asyncHandler(async (_req, res) => {
    const events = await query<RowDataPacket>(`SELECT * FROM xp_events ORDER BY starts_at DESC`);
    res.json(events);
  })
);

const eventSchema = z.object({
  name: z.string().min(2).max(100),
  multiplier: z.number().min(1).max(10),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  is_site_wide: z.boolean().optional(),
  ladder_id: z.number().int().positive().nullable().optional(),
});

router.post(
  "/events",
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const { name, multiplier, starts_at, ends_at, is_site_wide, ladder_id } = req.body;
    if (new Date(ends_at).getTime() <= new Date(starts_at).getTime())
      throw badRequest("ends_at must be after starts_at");
    const result = await execute(
      `INSERT INTO xp_events (name, multiplier, starts_at, ends_at, is_site_wide, ladder_id)
       VALUES (:name, :mult, :starts, :ends, :site, :ladder)`,
      {
        name,
        mult: multiplier,
        starts: starts_at,
        ends: ends_at,
        site: is_site_wide === false ? 0 : 1,
        ladder: ladder_id ?? null,
      }
    );
    res.status(201).json({ id: result.insertId });
  })
);

router.delete(
  "/events/:id",
  asyncHandler(async (req, res) => {
    await execute(`DELETE FROM xp_events WHERE id = :id`, { id: Number(req.params.id) });
    res.json({ ok: true });
  })
);

// ---- User search ----

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const q = `%${(req.query.q as string) ?? ""}%`;
    const users = await query<RowDataPacket>(
      `SELECT id, username, email, gamertag, xp, is_admin, created_at
       FROM users WHERE username LIKE :q OR email LIKE :q
       ORDER BY created_at DESC LIMIT 50`,
      { q }
    );
    res.json(users);
  })
);

export default router;
