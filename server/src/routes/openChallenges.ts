import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne, withTransaction } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest, conflict, forbidden, notFound } from "../util/http.js";
import { hasTeamRole } from "../services/teams.js";
import {
  assertRatingBand,
  assertNotRecentlyPlayed,
  assertInstantEligible,
  ladderRating,
} from "../services/matchmaking.js";
import { notifyTeam } from "../services/notifications.js";
import { recomputeRanks } from "../services/matchResolution.js";
import { startVeto } from "../services/veto.js";
import { openChallengeCap } from "../services/premium.js";
import type { OpenChallenge } from "@shared/types.js";
import { hasActiveMatch } from "../services/matchSides.js";

const router = Router();

const DEFAULT_TTL_MIN = 30;

interface OpenChallengeRow extends RowDataPacket, OpenChallenge {}

/** Mark any past-due open challenges as expired (called before reads). */
async function expireStale(): Promise<void> {
  await execute(
    `UPDATE open_challenges SET status = 'expired'
     WHERE status = 'open' AND expires_at <= NOW()`
  );
}

// ---- List the board for a ladder ----
router.get(
  "/",
  asyncHandler(async (req, res) => {
    await expireStale();
    const ladderId = req.query.ladder_id ? Number(req.query.ladder_id) : null;
    const challenges = await query<OpenChallengeRow>(
      `SELECT oc.*, t.name AS team_name, t.tag AS team_tag,
              lt.rating AS team_rating, l.name AS ladder_name
       FROM open_challenges oc
       JOIN teams t ON t.id = oc.team_id
       JOIN ladders l ON l.id = oc.ladder_id
       LEFT JOIN ladder_teams lt ON lt.ladder_id = oc.ladder_id AND lt.team_id = oc.team_id
       WHERE oc.status = 'open' AND (:ladder IS NULL OR oc.ladder_id = :ladder)
       ORDER BY oc.created_at DESC
       LIMIT 100`,
      { ladder: ladderId }
    );
    res.json(challenges);
  })
);

// ---- Post availability ----
const postSchema = z.object({
  ladder_id: z.number().int().positive(),
  team_id: z.number().int().positive(),
  best_of: z.number().int().min(1).max(9).optional(),
  game_mode: z.string().max(50).optional(),
  lineup: z.array(z.number().int().positive()).max(6).optional(),
  map_set: z.array(z.string()).max(9).optional(),
  scheduled_at: z.string().datetime().optional(),
  min_opponent_rating: z.number().int().min(0).optional(),
  max_opponent_rating: z.number().int().min(0).optional(),
  ttl_minutes: z.number().int().min(5).max(180).optional(),
}).refine(
  (b) =>
    b.min_opponent_rating === undefined ||
    b.max_opponent_rating === undefined ||
    b.min_opponent_rating <= b.max_opponent_rating,
  { message: "min_opponent_rating must not exceed max_opponent_rating" }
);

router.post(
  "/",
  authMiddleware,
  validateBody(postSchema),
  asyncHandler(async (req, res) => {
    const {
      ladder_id,
      team_id,
      best_of,
      game_mode,
      lineup,
      map_set,
      scheduled_at,
      min_opponent_rating,
      max_opponent_rating,
      ttl_minutes,
    } = req.body;

    if (!(await hasTeamRole(team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain to post availability");

    const enrolled = await queryOne<RowDataPacket>(
      `SELECT 1 FROM ladder_teams WHERE ladder_id = :ladder AND team_id = :team`,
      { ladder: ladder_id, team: team_id }
    );
    if (!enrolled) throw badRequest("Team must be enrolled in the ladder");

    // Same new-ladder cooldown a direct challenge enforces on the initiator —
    // posting an open challenge is initiating, so guard it here too (premium skips).
    await assertInstantEligible(req.user!.sub, team_id, ladder_id);

    // Every lineup member must actually be on the posting team.
    if (lineup && lineup.length) {
      const members = await query<RowDataPacket>(
        `SELECT user_id FROM team_members WHERE team_id = :team`,
        { team: team_id }
      );
      const memberIds = new Set(members.map((m) => m.user_id));
      if (!lineup.every((uid: number) => memberIds.has(uid)))
        throw badRequest("Lineup can only contain members of your team");
    }

    await expireStale();
    const cap = await openChallengeCap(req.user!.sub);
    const open = await queryOne<RowDataPacket>(
      `SELECT COUNT(*) AS c FROM open_challenges WHERE team_id = :team AND status = 'open'`,
      { team: team_id }
    );
    if ((open?.c ?? 0) >= cap)
      throw badRequest(`Max ${cap} open challenges reached${cap === 3 ? " (upgrade to Premium for 10)" : ""}`);

    // Cannot post while in an active match on this ladder.
    if (await hasActiveMatch(ladder_id, team_id)) throw conflict("Resolve your active match before posting availability");

    const result = await execute(
      `INSERT INTO open_challenges
         (ladder_id, team_id, best_of, game_mode, lineup, map_set, scheduled_at,
          min_opponent_rating, max_opponent_rating, expires_at)
       VALUES (:ladder, :team, :bo, :mode, :lineup, :maps, :scheduled, :minr, :maxr,
               (NOW() + INTERVAL :ttl MINUTE))`,
      {
        ladder: ladder_id,
        team: team_id,
        bo: best_of ?? 1,
        mode: game_mode ?? null,
        lineup: lineup && lineup.length ? JSON.stringify(lineup) : null,
        maps: map_set ? JSON.stringify(map_set) : null,
        scheduled: scheduled_at ?? null,
        minr: min_opponent_rating ?? 0,
        maxr: max_opponent_rating ?? 9999,
        ttl: ttl_minutes ?? DEFAULT_TTL_MIN,
      }
    );
    res.status(201).json({ id: result.insertId });
  })
);

// ---- Accept ----
const acceptSchema = z.object({ team_id: z.number().int().positive() });

router.post(
  "/:id/accept",
  authMiddleware,
  validateBody(acceptSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { team_id: acceptingTeamId } = req.body;

    if (!(await hasTeamRole(acceptingTeamId, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Must be owner/captain to accept");

    const matchId = await withTransaction(async (conn) => {
      const [rows] = await conn.query<OpenChallengeRow[]>(
        `SELECT * FROM open_challenges WHERE id = :id FOR UPDATE`,
        { id }
      );
      const oc = rows[0];
      if (!oc) throw notFound("Open challenge not found");
      if (oc.status !== "open") throw conflict("Challenge is no longer open");
      if (new Date(oc.expires_at).getTime() <= Date.now())
        throw conflict("Challenge has expired");
      if (oc.team_id === acceptingTeamId)
        throw badRequest("You cannot accept your own challenge");

      const [enrolledRows] = await conn.query<RowDataPacket[]>(
        `SELECT 1 FROM ladder_teams WHERE ladder_id = :l AND team_id = :t`,
        { l: oc.ladder_id, t: acceptingTeamId }
      );
      if (enrolledRows.length === 0) throw badRequest("Your team must be enrolled in the ladder");

      // Same guards as a direct challenge: new-ladder cooldown (premium skips)
      // and no accepting while the team already has an active match here.
      await assertInstantEligible(req.user!.sub, acceptingTeamId, oc.ladder_id);
      if (await hasActiveMatch(oc.ladder_id, acceptingTeamId, conn))
        throw conflict("Resolve your active match before accepting a challenge");

      // The poster may have entered another match since posting (e.g. one of
      // their other open posts was accepted) — don't stack a second live match.
      if (await hasActiveMatch(oc.ladder_id, oc.team_id, conn))
        throw conflict("That team is already in a live match on this ladder");

      // Honour the poster's rating filter.
      const myRating = await ladderRating(oc.ladder_id, acceptingTeamId);
      if (myRating < oc.min_opponent_rating || myRating > oc.max_opponent_rating)
        throw badRequest("Your rating is outside this challenge's accepted range");

      // Ladder-wide guards: band + 24h rematch.
      await assertRatingBand(oc.ladder_id, oc.team_id, acceptingTeamId);
      await assertNotRecentlyPlayed(oc.ladder_id, oc.team_id, acceptingTeamId);

      const [matchResult] = await conn.query<import("mysql2").ResultSetHeader>(
        `INSERT INTO matches
           (ladder_id, challenger_team_id, challenged_team_id, scheduled_at,
            best_of, game_mode, map_set, status, accepted_at)
         VALUES (:ladder, :a, :b, :scheduled, :bo, :mode, :maps, 'in_progress', CURRENT_TIMESTAMP)`,
        {
          ladder: oc.ladder_id,
          a: oc.team_id,
          b: acceptingTeamId,
          scheduled: oc.scheduled_at,
          bo: oc.best_of,
          mode: oc.game_mode ?? null,
          maps: oc.map_set ? JSON.stringify(oc.map_set) : null,
        }
      );
      const newMatchId = matchResult.insertId;

      // Seed the poster's pre-selected lineup into "who's playing".
      const posterLineup: number[] = Array.isArray(oc.lineup)
        ? (oc.lineup as number[])
        : oc.lineup
          ? JSON.parse(oc.lineup as unknown as string)
          : [];
      for (const uid of posterLineup) {
        await conn.query(
          `INSERT IGNORE INTO match_players (match_id, user_id, team_id, confirmed_at)
           VALUES (:m, :u, :t, NOW())`,
          { m: newMatchId, u: uid, t: oc.team_id }
        );
      }

      await conn.query(
        `UPDATE open_challenges SET status = 'accepted', accepted_by_team_id = :t, match_id = :m
         WHERE id = :id`,
        { t: acceptingTeamId, m: newMatchId, id }
      );
      // Both teams are now in a live match on this ladder, so any other open
      // posts of theirs here can no longer be honoured — take them off the board.
      await conn.query(
        `UPDATE open_challenges SET status = 'cancelled'
         WHERE ladder_id = :ladder AND status = 'open' AND id <> :id
           AND team_id IN (:a, :b)`,
        { ladder: oc.ladder_id, id, a: oc.team_id, b: acceptingTeamId }
      );
      await recomputeRanks(conn, oc.ladder_id);
      return newMatchId;
    });

    // Best-of-3+ on a ladder with a map pool kicks off a veto.
    await startVeto(matchId);
    const challenge = await queryOne<OpenChallengeRow>(
      `SELECT team_id FROM open_challenges WHERE id = :id`,
      { id }
    );
    if (challenge) await notifyTeam(challenge.team_id, "open_challenge_accepted", { match_id: matchId });
    res.status(201).json({ match_id: matchId });
  })
);

// ---- Cancel (poster only) ----
router.delete(
  "/:id",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const oc = await queryOne<OpenChallengeRow>(`SELECT * FROM open_challenges WHERE id = :id`, {
      id,
    });
    if (!oc) throw notFound("Open challenge not found");
    if (!(await hasTeamRole(oc.team_id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Only the posting team can cancel");
    if (oc.status !== "open") throw badRequest("Only open challenges can be cancelled");
    await execute(`UPDATE open_challenges SET status = 'cancelled' WHERE id = :id`, { id });
    res.json({ ok: true });
  })
);

export default router;
