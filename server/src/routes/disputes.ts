import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, queryOne } from "../db/pool.js";
import { authMiddleware, optionalAuthMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest, forbidden, notFound } from "../util/http.js";
import { getMemberRole } from "../services/teams.js";
import { canVote, voteTally } from "../services/disputes.js";
import { proofUrl } from "../util/zod.js";

const router = Router();

// Dispute detail + vote tally (viewer identity optional: enables can_vote/my_vote).
router.get(
  "/:id",
  optionalAuthMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    // staff_notes is admin-internal (set only via the admin resolve endpoint) and
    // must never reach this public/optional-auth endpoint.
    const dispute = await queryOne<RowDataPacket>(
      `SELECT d.id, d.match_id, d.filed_by_team_id, d.filed_by_user_id, d.reason,
              d.proof_url, d.status, d.resolution, d.resolved_by, d.resolved_winner_team_id,
              d.ticket_number, d.priority, d.opponent_response, d.opponent_proof_url,
              d.opponent_responded_at, d.vote_deadline, d.created_at,
              m.ladder_id, m.challenger_team_id, m.challenged_team_id,
              ct.name AS challenger_name, dt.name AS challenged_name
       FROM disputes d
       JOIN matches m ON m.id = d.match_id
       JOIN teams ct ON ct.id = m.challenger_team_id
       JOIN teams dt ON dt.id = m.challenged_team_id
       WHERE d.id = :id`,
      { id }
    );
    if (!dispute) throw notFound("Dispute not found");
    res.json({ ...dispute, tally: await voteTally(id, req.user?.sub) });
  })
);

// Cast a community vote (trusted voters only; standard disputes in voting).
const voteSchema = z.object({ team_id: z.number().int().positive() });
router.post(
  "/:id/vote",
  authMiddleware,
  validateBody(voteSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.user!.sub;
    const { team_id } = req.body;

    const dispute = await queryOne<RowDataPacket>(
      `SELECT d.status, d.vote_deadline, m.challenger_team_id, m.challenged_team_id
       FROM disputes d JOIN matches m ON m.id = d.match_id WHERE d.id = :id`,
      { id }
    );
    if (!dispute) throw notFound("Dispute not found");
    if (dispute.status !== "voting") throw badRequest("This dispute is not open for voting");
    if (dispute.vote_deadline && new Date(dispute.vote_deadline).getTime() < Date.now())
      throw badRequest("Voting has closed");
    if (![dispute.challenger_team_id, dispute.challenged_team_id].includes(team_id))
      throw badRequest("Vote must be for one of the two teams");

    // Can't vote on your own match.
    if (
      (await getMemberRole(dispute.challenger_team_id, userId)) ||
      (await getMemberRole(dispute.challenged_team_id, userId))
    )
      throw forbidden("You cannot vote on a match you played in");
    if (!(await canVote(userId)))
      throw forbidden("Only trusted voters (10+ matches, <3 disputes) may vote");

    await execute(
      `INSERT INTO dispute_votes (dispute_id, voter_user_id, voted_for_team_id)
       VALUES (:d, :u, :t)
       ON DUPLICATE KEY UPDATE voted_for_team_id = VALUES(voted_for_team_id)`,
      { d: id, u: userId, t: team_id }
    );
    res.json({ ok: true, tally: await voteTally(id, userId) });
  })
);

// Opposing team posts their response + proof.
const respondSchema = z.object({
  response: z.string().min(3).max(2000),
  proof_url: proofUrl(500).optional(),
});
router.post(
  "/:id/respond",
  authMiddleware,
  validateBody(respondSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.user!.sub;
    const dispute = await queryOne<RowDataPacket>(
      `SELECT d.filed_by_team_id, d.status, m.challenger_team_id, m.challenged_team_id
       FROM disputes d JOIN matches m ON m.id = d.match_id WHERE d.id = :id`,
      { id }
    );
    if (!dispute) throw notFound("Dispute not found");
    if (dispute.status === "resolved") throw badRequest("This dispute is already resolved");
    const opponentTeam =
      dispute.filed_by_team_id === dispute.challenger_team_id
        ? dispute.challenged_team_id
        : dispute.challenger_team_id;
    if (!(await getMemberRole(opponentTeam, userId)))
      throw forbidden("Only the opposing team can respond");

    await execute(
      `UPDATE disputes SET opponent_response = :r, opponent_proof_url = :p,
          opponent_responded_at = NOW() WHERE id = :id`,
      { r: req.body.response, p: req.body.proof_url ?? null, id }
    );
    res.json({ ok: true });
  })
);

export default router;
