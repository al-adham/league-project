import { Router } from "express";
import { z } from "zod";
import fs from "fs/promises";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne, withTransaction } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { imageUpload } from "../middleware/upload.js";
import {
  asyncHandler,
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "../util/http.js";
import { hasTeamRole } from "../services/teams.js";
import { opponentOf, userTeamInMatch } from "../services/matchSides.js";
import { proofUrl } from "../util/zod.js";
import { notifyTeam } from "../services/notifications.js";
import { tryResolveMatch } from "../services/matchResolution.js";
import {
  assertRatingBand,
  assertNotRecentlyPlayed,
  assertInstantEligible,
} from "../services/matchmaking.js";
import { startVeto, getVetoView, banMap } from "../services/veto.js";
import { createDispute } from "../services/disputes.js";
import { analyzeScoreboard, isSupportedMediaType } from "../services/scoreVision.js";
import type { Match, ScoreboardAnalysis } from "@shared/types.js";

const router = Router();

interface MatchRow extends RowDataPacket, Match {}

const MAX_OPEN_CHALLENGES = 5;
const OPEN_STATUSES = "('pending','accepted','in_progress','awaiting_results','disputed')";

// Shared SELECT + joins for a match row enriched with ladder/team names.
// Append a WHERE/ORDER/LIMIT clause to use it.
const MATCH_SELECT = `
  SELECT m.*, l.name AS ladder_name,
         l.game AS game, l.platform AS platform, l.region AS region,
         l.format AS format, l.mode AS mode,
         ct.name AS challenger_name, ct.tag AS challenger_tag,
         ct.rating AS challenger_rating, ct.wins AS challenger_wins, ct.losses AS challenger_losses,
         dt.name AS challenged_name, dt.tag AS challenged_tag,
         dt.rating AS challenged_rating, dt.wins AS challenged_wins, dt.losses AS challenged_losses
  FROM matches m
  JOIN ladders l ON l.id = m.ladder_id
  JOIN teams ct ON ct.id = m.challenger_team_id
  JOIN teams dt ON dt.id = m.challenged_team_id`;

async function getMatchOrThrow(id: number): Promise<MatchRow> {
  const match = await queryOne<MatchRow>(
    `${MATCH_SELECT} WHERE m.id = :id`,
    { id }
  );
  if (!match) throw notFound("Match not found");
  return match;
}

// ---- Create challenge ----

const challengeSchema = z.object({
  ladder_id: z.number().int().positive(),
  challenger_team_id: z.number().int().positive(),
  challenged_team_id: z.number().int().positive(),
  scheduled_at: z.string().datetime().optional(),
  best_of: z.number().int().min(1).max(9).optional(),
  map_set: z.array(z.string()).max(9).optional(),
});

router.post(
  "/challenge",
  authMiddleware,
  validateBody(challengeSchema),
  asyncHandler(async (req, res) => {
    const { ladder_id, challenger_team_id, challenged_team_id, scheduled_at, best_of, map_set } =
      req.body;
    if (challenger_team_id === challenged_team_id)
      throw badRequest("A team cannot challenge itself");

    if (!(await hasTeamRole(challenger_team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain of the challenging team");

    // Both teams enrolled?
    const enrolled = await query<RowDataPacket>(
      `SELECT team_id FROM ladder_teams
       WHERE ladder_id = :ladder AND team_id IN (:a, :b)`,
      { ladder: ladder_id, a: challenger_team_id, b: challenged_team_id }
    );
    if (enrolled.length < 2)
      throw badRequest("Both teams must be enrolled in the ladder");

    // Rate limit: max open challenges per team.
    const openCount = await queryOne<RowDataPacket>(
      `SELECT COUNT(*) AS c FROM matches
       WHERE challenger_team_id = :team AND status = 'pending'`,
      { team: challenger_team_id }
    );
    if ((openCount?.c ?? 0) >= MAX_OPEN_CHALLENGES)
      throw badRequest(`Max ${MAX_OPEN_CHALLENGES} open challenges reached`);

    // No existing active match between these two in this ladder.
    const dup = await queryOne<RowDataPacket>(
      `SELECT id FROM matches
       WHERE ladder_id = :ladder
         AND status IN ${OPEN_STATUSES}
         AND ((challenger_team_id = :a AND challenged_team_id = :b)
           OR (challenger_team_id = :b AND challenged_team_id = :a))`,
      { ladder: ladder_id, a: challenger_team_id, b: challenged_team_id }
    );
    if (dup) throw conflict("An active match already exists between these teams in this ladder");

    // Matchmaking guards: eligibility cooldown + rating band + no 24h rematch.
    await assertInstantEligible(req.user!.sub, challenger_team_id, ladder_id);
    await assertRatingBand(ladder_id, challenger_team_id, challenged_team_id);
    await assertNotRecentlyPlayed(ladder_id, challenger_team_id, challenged_team_id);

    const result = await execute(
      `INSERT INTO matches
         (ladder_id, challenger_team_id, challenged_team_id, scheduled_at, best_of, map_set, status)
       VALUES (:ladder, :a, :b, :scheduled, :bo, :maps, 'pending')`,
      {
        ladder: ladder_id,
        a: challenger_team_id,
        b: challenged_team_id,
        scheduled: scheduled_at ?? null,
        bo: best_of ?? 1,
        maps: map_set ? JSON.stringify(map_set) : null,
      }
    );
    await notifyTeam(challenged_team_id, "challenge_received", {
      match_id: result.insertId,
      from_team_id: challenger_team_id,
      ladder_id,
    });
    res.status(201).json(await getMatchOrThrow(result.insertId));
  })
);

// ---- List & detail ----

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { team_id, ladder_id, status } = req.query;
    const matches = await query<MatchRow>(
      `${MATCH_SELECT}
       WHERE (:team IS NULL OR m.challenger_team_id = :team OR m.challenged_team_id = :team)
         AND (:ladder IS NULL OR m.ladder_id = :ladder)
         AND (:status IS NULL OR m.status = :status)
       ORDER BY m.created_at DESC
       LIMIT 100`,
      {
        team: team_id ? Number(team_id) : null,
        ladder: ladder_id ? Number(ladder_id) : null,
        status: (status as string) ?? null,
      }
    );
    res.json(matches);
  })
);

// All matches involving any team the authenticated user belongs to.
router.get(
  "/mine",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const matches = await query<MatchRow>(
      `${MATCH_SELECT}
       WHERE m.challenger_team_id IN (SELECT team_id FROM team_members WHERE user_id = :uid)
          OR m.challenged_team_id IN (SELECT team_id FROM team_members WHERE user_id = :uid)
       ORDER BY m.created_at DESC
       LIMIT 100`,
      { uid: req.user!.sub }
    );
    res.json(matches);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const match = await getMatchOrThrow(id);
    const results = await query<RowDataPacket>(
      `SELECT * FROM match_results WHERE match_id = :id`,
      { id }
    );
    // staff_notes is admin-internal and must never reach this public endpoint.
    const disputes = await query<RowDataPacket>(
      `SELECT id, match_id, filed_by_team_id, filed_by_user_id, reason, proof_url,
              status, resolution, resolved_by, resolved_winner_team_id, ticket_number,
              priority, opponent_response, opponent_proof_url, opponent_responded_at,
              vote_deadline, created_at
       FROM disputes WHERE match_id = :id ORDER BY created_at DESC`,
      { id }
    );
    const players = await query<RowDataPacket>(
      `SELECT mp.match_id, mp.user_id, mp.team_id, mp.confirmed_at,
              u.username, u.gamertag, u.avatar_url, u.xp,
              u.total_wins, u.total_losses,
              rt.name AS tier_name, rt.color_hex AS tier_color,
              (SELECT COUNT(*) FROM user_trophies ut JOIN trophies t ON t.id = ut.trophy_id
                 WHERE ut.user_id = u.id AND t.rarity = 'platinum') AS elite_trophies,
              (SELECT COUNT(*) FROM user_trophies ut JOIN trophies t ON t.id = ut.trophy_id
                 WHERE ut.user_id = u.id AND t.rarity = 'gold') AS gold_trophies
       FROM match_players mp
       JOIN users u ON u.id = mp.user_id
       LEFT JOIN rank_tiers rt ON u.xp >= rt.min_xp AND u.xp <= rt.max_xp
       WHERE mp.match_id = :id`,
      { id }
    );
    res.json({ ...match, results, disputes, players });
  })
);

// ---- State transitions ----

async function requireChallengedRole(matchId: number, userId: number): Promise<MatchRow> {
  const match = await getMatchOrThrow(matchId);
  if (!(await hasTeamRole(match.challenged_team_id, userId, ["owner", "captain"])))
    throw forbidden("Must be owner/captain of the challenged team");
  return match;
}

const acceptSchema = z.object({
  lineup: z.array(z.number().int().positive()).max(12).optional(),
});

router.post(
  "/:id/accept",
  authMiddleware,
  validateBody(acceptSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const match = await requireChallengedRole(id, req.user!.sub);
    if (match.status !== "pending") throw badRequest("Challenge is not pending");
    // Conditional update so a double-click / concurrent decline can't both win.
    const claimed = await execute(
      `UPDATE matches SET status = 'in_progress', accepted_at = CURRENT_TIMESTAMP
       WHERE id = :id AND status = 'pending'`,
      { id }
    );
    if (claimed.affectedRows === 0) throw conflict("Challenge is no longer pending");
    if (req.body.lineup?.length)
      await setLineup(id, match.challenged_team_id, req.body.lineup);
    await startVeto(id);
    await notifyTeam(match.challenger_team_id, "challenge_accepted", { match_id: id });
    res.json(await getMatchOrThrow(id));
  })
);

/** Replace a team's recorded lineup for a match (members of that team only). */
async function setLineup(matchId: number, teamId: number, userIds: number[]): Promise<void> {
  // Keep only ids that are actually on the team.
  const members = await query<RowDataPacket>(
    `SELECT user_id FROM team_members WHERE team_id = :team`,
    { team: teamId }
  );
  const allowed = new Set(members.map((m) => m.user_id as number));
  const valid = userIds.filter((u) => allowed.has(u));
  if (valid.length === 0) throw badRequest("Lineup must include members of your team");

  await execute(`DELETE FROM match_players WHERE match_id = :m AND team_id = :t`, {
    m: matchId,
    t: teamId,
  });
  for (const uid of valid) {
    await execute(
      `INSERT INTO match_players (match_id, user_id, team_id, confirmed_at)
       VALUES (:m, :u, :t, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE confirmed_at = CURRENT_TIMESTAMP`,
      { m: matchId, u: uid, t: teamId }
    );
  }
}

const lineupSchema = z.object({
  team_id: z.number().int().positive(),
  lineup: z.array(z.number().int().positive()).min(1).max(12),
});

// Set/replace your team's lineup for a match (owner/captain).
router.post(
  "/:id/lineup",
  authMiddleware,
  validateBody(lineupSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { team_id, lineup } = req.body;
    const match = await getMatchOrThrow(id);
    if (![match.challenger_team_id, match.challenged_team_id].includes(team_id))
      throw badRequest("Team is not in this match");
    if (!(await hasTeamRole(team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain to set the lineup");
    if (!["pending", "accepted", "in_progress"].includes(match.status))
      throw badRequest("Lineup is locked once results are in");
    await setLineup(id, team_id, lineup);
    res.json({ ok: true });
  })
);

// ---- Map veto ----

router.get(
  "/:id/veto",
  asyncHandler(async (req, res) => {
    res.json(await getVetoView(Number(req.params.id)));
  })
);

const banSchema = z.object({
  team_id: z.number().int().positive(),
  map_name: z.string().min(1).max(100),
});

router.post(
  "/:id/veto/ban",
  authMiddleware,
  validateBody(banSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { team_id, map_name } = req.body;
    const match = await getMatchOrThrow(id);
    if (![match.challenger_team_id, match.challenged_team_id].includes(team_id))
      throw badRequest("Team is not in this match");
    if (!(await hasTeamRole(team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain to veto");
    res.json(await banMap(id, team_id, map_name));
  })
);

router.post(
  "/:id/decline",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const match = await requireChallengedRole(id, req.user!.sub);
    if (match.status !== "pending") throw badRequest("Challenge is not pending");
    const declined = await execute(
      `UPDATE matches SET status = 'declined' WHERE id = :id AND status = 'pending'`,
      { id }
    );
    if (declined.affectedRows === 0) throw conflict("Challenge is no longer pending");
    await notifyTeam(match.challenger_team_id, "challenge_declined", { match_id: id });
    res.json(await getMatchOrThrow(id));
  })
);

router.post(
  "/:id/cancel",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const match = await getMatchOrThrow(id);
    if (!(await hasTeamRole(match.challenger_team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain of the challenging team");
    if (match.status !== "pending") throw badRequest("Can only cancel a pending challenge");
    const cancelled = await execute(
      `UPDATE matches SET status = 'cancelled' WHERE id = :id AND status = 'pending'`,
      { id }
    );
    if (cancelled.affectedRows === 0) throw conflict("Challenge is no longer pending");
    res.json(await getMatchOrThrow(id));
  })
);

// ---- AI scoreboard analysis (assists result submission, doesn't replace it) ----

const scoreboardUpload = imageUpload("scoreboards");

router.post(
  "/:id/analyze-result",
  authMiddleware,
  scoreboardUpload.single("file"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.user!.sub;
    const match = await getMatchOrThrow(id);

    if (!["in_progress", "awaiting_results"].includes(match.status))
      throw badRequest("Match is not ready for results");
    if (!req.file) throw badRequest("Scoreboard image is required");

    if (!(await userTeamInMatch(match, userId))) throw forbidden("You are not on either team");

    const proof_url = `/uploads/scoreboards/${req.file.filename}`;
    const mediaType = req.file.mimetype;

    if (!isSupportedMediaType(mediaType)) {
      // Multer's fileFilter already restricts to a fixed set of raster types,
      // so this only trips if that set and the vision service's set drift.
      return res.json(fallback(proof_url, "Unsupported image type for analysis"));
    }

    try {
      const rosters = await query<RowDataPacket>(
        `SELECT mp.team_id, u.gamertag, u.username
         FROM match_players mp JOIN users u ON u.id = mp.user_id
         WHERE mp.match_id = :id AND mp.team_id IN (:ct, :dt)`,
        { id, ct: match.challenger_team_id, dt: match.challenged_team_id }
      );
      const gamertagsFor = (teamId: number) =>
        rosters
          .filter((r) => r.team_id === teamId)
          .map((r) => (r.gamertag as string) || (r.username as string));

      const buffer = await fs.readFile(req.file.path);
      const result = await analyzeScoreboard({
        imageBase64: buffer.toString("base64"),
        mediaType,
        challenger: {
          tag: match.challenger_tag ?? "",
          name: match.challenger_name ?? "",
          gamertags: gamertagsFor(match.challenger_team_id),
        },
        challenged: {
          tag: match.challenged_tag ?? "",
          name: match.challenged_name ?? "",
          gamertags: gamertagsFor(match.challenged_team_id),
        },
      });

      const winner_team_id =
        result.winner === "challenger"
          ? match.challenger_team_id
          : result.winner === "challenged"
            ? match.challenged_team_id
            : null;

      const body: ScoreboardAnalysis = {
        winner_team_id,
        score_challenger: result.score_challenger,
        score_challenged: result.score_challenged,
        confidence: result.confidence,
        reasoning: result.reasoning,
        proof_url,
      };
      res.json(body);
    } catch (err) {
      // AI assist is best-effort — a failure here shouldn't block the human
      // from still submitting a result manually with the uploaded photo as proof.
      res.json(fallback(proof_url, err instanceof Error ? err.message : "Analysis failed"));
    }
  })
);

function fallback(proof_url: string, reason: string): ScoreboardAnalysis {
  return {
    winner_team_id: null,
    score_challenger: null,
    score_challenged: null,
    confidence: "low",
    reasoning: reason,
    proof_url,
  };
}

// ---- Result submission ----

const resultSchema = z.object({
  winner_team_id: z.number().int().positive(),
  score_challenger: z.string().max(20).optional(),
  score_challenged: z.string().max(20).optional(),
  proof_url: proofUrl(500).optional(),
  notes: z.string().max(2000).optional(),
});

router.post(
  "/:id/submit-result",
  authMiddleware,
  validateBody(resultSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.user!.sub;
    const match = await getMatchOrThrow(id);

    if (!["in_progress", "awaiting_results"].includes(match.status))
      throw badRequest("Match is not ready for results");

    // Results can only be submitted once the scheduled time has passed.
    if (match.scheduled_at && new Date(match.scheduled_at).getTime() > Date.now())
      throw badRequest("Results cannot be submitted before the scheduled match time");

    // Which team is this user submitting for?
    const submittingTeamId = await userTeamInMatch(match, userId);
    if (!submittingTeamId) throw forbidden("You are not on either team");

    const { winner_team_id, score_challenger, score_challenged, proof_url, notes } = req.body;
    if (![match.challenger_team_id, match.challenged_team_id].includes(winner_team_id))
      throw badRequest("Winner must be one of the two teams");

    await execute(
      `INSERT INTO match_results
         (match_id, submitting_team_id, submitting_user_id, winner_team_id,
          score_challenger, score_challenged, proof_url, notes)
       VALUES (:match, :team, :user, :winner, :sc, :sd, :proof, :notes)
       ON DUPLICATE KEY UPDATE
          winner_team_id = VALUES(winner_team_id),
          score_challenger = VALUES(score_challenger),
          score_challenged = VALUES(score_challenged),
          proof_url = VALUES(proof_url),
          notes = VALUES(notes),
          submitting_user_id = VALUES(submitting_user_id),
          submitted_at = CURRENT_TIMESTAMP`,
      {
        match: id,
        team: submittingTeamId,
        user: userId,
        winner: winner_team_id,
        sc: score_challenger ?? null,
        sd: score_challenged ?? null,
        proof: proof_url ?? null,
        notes: notes ?? null,
      }
    );

    // Notify the opponent that a result landed.
    await notifyTeam(opponentOf(match, submittingTeamId), "result_submitted", { match_id: id });

    const status = await tryResolveMatch(id);
    res.json(await getMatchOrThrow(id).then((m) => ({ ...m, status })));
  })
);

// ---- Disputes ----

const disputeSchema = z.object({
  reason: z.string().min(3).max(2000),
  proof_url: proofUrl(500).optional(),
});

router.post(
  "/:id/dispute",
  authMiddleware,
  validateBody(disputeSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const userId = req.user!.sub;
    const match = await getMatchOrThrow(id);

    const teamId = await userTeamInMatch(match, userId);
    if (!teamId) throw forbidden("You are not on either team");

    // Only a live match awaiting a verdict can be disputed — never a
    // pending/declined/cancelled one, and never a completed one: its ratings and
    // records are already applied, and resolving a dispute would apply them again.
    // Check + insert + status flip run under one row lock so a concurrent result
    // submission or second dispute can't slip in between.
    const disputeId = await withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        `SELECT status FROM matches WHERE id = :id FOR UPDATE`,
        { id }
      );
      if (!["in_progress", "awaiting_results"].includes(rows[0]?.status))
        throw badRequest("This match can't be disputed in its current state");
      const [open] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM disputes WHERE match_id = :id AND status <> 'resolved' LIMIT 1`,
        { id }
      );
      if (open.length) throw conflict("A dispute is already open for this match");

      const newId = await createDispute(
        conn,
        id,
        teamId,
        userId,
        req.body.reason,
        req.body.proof_url ?? null
      );
      await conn.query(`UPDATE matches SET status = 'disputed' WHERE id = :id`, { id });
      return newId;
    });
    await notifyTeam(match.challenger_team_id, "match_disputed", { match_id: id });
    await notifyTeam(match.challenged_team_id, "match_disputed", { match_id: id });
    res.status(201).json({ id: disputeId });
  })
);

export default router;
