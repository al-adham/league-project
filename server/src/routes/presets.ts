import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, forbidden, notFound } from "../util/http.js";
import { isPremium } from "../services/premium.js";
import type { MatchPreset } from "@shared/types.js";

const router = Router();
router.use(authMiddleware);

interface PresetRow extends RowDataPacket, MatchPreset {}

// Saved match settings are a premium feature.
async function requirePremium(userId: number): Promise<void> {
  if (!(await isPremium(userId))) throw forbidden("Match presets are a premium feature");
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const presets = await query<PresetRow>(
      `SELECT * FROM match_presets WHERE user_id = :u ORDER BY created_at DESC`,
      { u: req.user!.sub }
    );
    res.json(presets);
  })
);

const presetSchema = z.object({
  name: z.string().min(1).max(100),
  ladder_id: z.number().int().positive().nullable().optional(),
  best_of: z.number().int().min(1).max(9).optional(),
  map_set: z.array(z.string()).max(9).optional(),
  rating_min: z.number().int().min(0).optional(),
  rating_max: z.number().int().min(0).optional(),
});

router.post(
  "/",
  validateBody(presetSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    await requirePremium(userId);
    const { name, ladder_id, best_of, map_set, rating_min, rating_max } = req.body;
    const result = await execute(
      `INSERT INTO match_presets
         (user_id, name, ladder_id, best_of, map_set, rating_min, rating_max)
       VALUES (:u, :name, :ladder, :bo, :maps, :rmin, :rmax)`,
      {
        u: userId,
        name,
        ladder: ladder_id ?? null,
        bo: best_of ?? 1,
        maps: map_set ? JSON.stringify(map_set) : null,
        rmin: rating_min ?? 0,
        rmax: rating_max ?? 9999,
      }
    );
    res.status(201).json({ id: result.insertId });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const preset = await queryOne<PresetRow>(`SELECT user_id FROM match_presets WHERE id = :id`, {
      id,
    });
    if (!preset) throw notFound("Preset not found");
    if (preset.user_id !== req.user!.sub) throw forbidden("Not your preset");
    await execute(`DELETE FROM match_presets WHERE id = :id`, { id });
    res.json({ ok: true });
  })
);

export default router;
