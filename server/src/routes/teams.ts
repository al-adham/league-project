import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { execute, query, queryOne, withTransaction } from "../db/pool.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  asyncHandler,
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "../util/http.js";
import { getMemberRole, hasTeamRole } from "../services/teams.js";
import { httpUrl } from "../util/zod.js";
import { notify } from "../services/notifications.js";
import { spendCredits, COSTS } from "../services/credits.js";
import { getActiveSeason, isTeamRosterLocked } from "../services/season.js";
import { isPremium } from "../services/premium.js";
import type { Team, TeamInvite, TeamMember } from "@shared/types.js";

const router = Router();

interface TeamRow extends RowDataPacket, Team {}
interface MemberRow extends RowDataPacket, TeamMember {}
interface InviteRow extends RowDataPacket, TeamInvite {}

/** Members of a team with user details, ordered owner -> captain -> member. */
function loadTeamMembers(teamId: number): Promise<MemberRow[]> {
  return query<MemberRow>(
    `SELECT tm.team_id, tm.user_id, tm.role, tm.joined_at,
            u.username, u.gamertag, u.avatar_url
     FROM team_members tm JOIN users u ON u.id = tm.user_id
     WHERE tm.team_id = :id
     ORDER BY FIELD(tm.role,'owner','captain','member'), tm.joined_at`,
    { id: teamId }
  );
}

// ---- Create / read / update / delete ----

const createSchema = z.object({
  name: z.string().min(2).max(100),
  tag: z.string().min(1).max(6),
  logo_url: httpUrl(255).optional(),
});

router.post(
  "/",
  authMiddleware,
  validateBody(createSchema),
  asyncHandler(async (req, res) => {
    const ownerId = req.user!.sub;
    const { name, tag, logo_url } = req.body;
    const teamId = await withTransaction(async (conn) => {
      const [result] = await conn.query<import("mysql2").ResultSetHeader>(
        `INSERT INTO teams (name, tag, logo_url, owner_id) VALUES (:name, :tag, :logo, :owner)`,
        { name, tag, logo: logo_url ?? null, owner: ownerId }
      );
      const id = result.insertId;
      await conn.query(
        `INSERT INTO team_members (team_id, user_id, role) VALUES (:id, :owner, 'owner')`,
        { id, owner: ownerId }
      );
      return id;
    });
    const team = await queryOne<TeamRow>(`SELECT * FROM teams WHERE id = :id`, { id: teamId });
    res.status(201).json(team);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const team = await queryOne<TeamRow>(`SELECT * FROM teams WHERE id = :id`, { id });
    if (!team) throw notFound("Team not found");
    const members = await loadTeamMembers(id);
    const recentMatches = await query<RowDataPacket>(
      `SELECT m.*, l.name AS ladder_name,
              ct.name AS challenger_name, ct.tag AS challenger_tag,
              dt.name AS challenged_name, dt.tag AS challenged_tag
       FROM matches m
       JOIN ladders l ON l.id = m.ladder_id
       JOIN teams ct ON ct.id = m.challenger_team_id
       JOIN teams dt ON dt.id = m.challenged_team_id
       WHERE m.challenger_team_id = :id OR m.challenged_team_id = :id
       ORDER BY m.created_at DESC LIMIT 10`,
      { id }
    );
    const ladders = await query<RowDataPacket>(
      `SELECT l.id, l.name, l.game, l.mode, lt.\`rank\`, lt.wins, lt.losses, lt.rating
       FROM ladder_teams lt JOIN ladders l ON l.id = lt.ladder_id
       WHERE lt.team_id = :id`,
      { id }
    );
    res.json({ ...team, members, recentMatches, ladders });
  })
);

router.get(
  "/:id/members",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const members = await loadTeamMembers(id);
    res.json(members);
  })
);

const patchSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  tag: z.string().min(1).max(6).optional(),
  logo_url: httpUrl(255).optional(),
});

router.patch(
  "/:id",
  authMiddleware,
  validateBody(patchSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await hasTeamRole(id, req.user!.sub, ["owner", "captain"])))
      throw forbidden("Owner or captain only");
    const { name, tag, logo_url } = req.body;
    await execute(
      `UPDATE teams SET
         name = COALESCE(:name, name),
         tag = COALESCE(:tag, tag),
         logo_url = COALESCE(:logo, logo_url)
       WHERE id = :id`,
      { name: name ?? null, tag: tag ?? null, logo: logo_url ?? null, id }
    );
    res.json(await queryOne<TeamRow>(`SELECT * FROM teams WHERE id = :id`, { id }));
  })
);

router.delete(
  "/:id",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const team = await queryOne<TeamRow>(`SELECT owner_id FROM teams WHERE id = :id`, { id });
    if (!team) throw notFound("Team not found");
    if (team.owner_id !== req.user!.sub) throw forbidden("Only the owner can disband the team");
    await execute(`DELETE FROM teams WHERE id = :id`, { id });
    res.json({ ok: true });
  })
);

// ---- Invites ----

const inviteSchema = z.object({ username: z.string().min(1) });

router.post(
  "/:id/invite",
  authMiddleware,
  validateBody(inviteSchema),
  asyncHandler(async (req, res) => {
    const teamId = Number(req.params.id);
    const inviterId = req.user!.sub;
    if (!(await hasTeamRole(teamId, inviterId, ["owner", "captain"])))
      throw forbidden("Owner or captain only");

    const target = await queryOne<RowDataPacket>(
      `SELECT id FROM users WHERE username = :username`,
      { username: req.body.username }
    );
    if (!target) throw notFound("User not found");

    if (await getMemberRole(teamId, target.id))
      throw conflict("User is already on this team");

    const existing = await queryOne<InviteRow>(
      `SELECT id FROM team_invites
       WHERE team_id = :teamId AND invited_user_id = :uid AND status = 'pending'`,
      { teamId, uid: target.id }
    );
    if (existing) throw conflict("Invite already pending");

    const result = await execute(
      `INSERT INTO team_invites (team_id, invited_user_id, invited_by)
       VALUES (:teamId, :uid, :inviter)`,
      { teamId, uid: target.id, inviter: inviterId }
    );
    const team = await queryOne<TeamRow>(`SELECT name, tag FROM teams WHERE id = :id`, { id: teamId });
    await notify(target.id, "team_invite", {
      invite_id: result.insertId,
      team_id: teamId,
      team_name: team?.name,
    });
    res.status(201).json({ id: result.insertId });
  })
);

router.get(
  "/invites/me",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const invites = await query<InviteRow>(
      `SELECT ti.*, t.name AS team_name, t.tag AS team_tag
       FROM team_invites ti JOIN teams t ON t.id = ti.team_id
       WHERE ti.invited_user_id = :uid AND ti.status = 'pending'
       ORDER BY ti.created_at DESC`,
      { uid: req.user!.sub }
    );
    res.json(invites);
  })
);

router.post(
  "/invites/:inviteId/accept",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const inviteId = Number(req.params.inviteId);
    const userId = req.user!.sub;
    const invite = await queryOne<InviteRow>(
      `SELECT * FROM team_invites WHERE id = :id`,
      { id: inviteId }
    );
    if (!invite || invite.invited_user_id !== userId) throw notFound("Invite not found");
    if (invite.status !== "pending") throw badRequest("Invite already resolved");

    // Roster lock: no additions to teams enrolled in active ladders.
    if (await isTeamRosterLocked(invite.team_id))
      throw badRequest("Roster is locked for the playoffs — invites cannot be accepted until the season ends");

    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT IGNORE INTO team_members (team_id, user_id, role) VALUES (:team, :uid, 'member')`,
        { team: invite.team_id, uid: userId }
      );
      await conn.query(
        `UPDATE team_invites SET status = 'accepted' WHERE id = :id`,
        { id: inviteId }
      );
    });
    res.json({ ok: true, team_id: invite.team_id });
  })
);

router.post(
  "/invites/:inviteId/decline",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const inviteId = Number(req.params.inviteId);
    const invite = await queryOne<InviteRow>(
      `SELECT * FROM team_invites WHERE id = :id`,
      { id: inviteId }
    );
    if (!invite || invite.invited_user_id !== req.user!.sub) throw notFound("Invite not found");
    await execute(`UPDATE team_invites SET status = 'declined' WHERE id = :id`, { id: inviteId });
    res.json({ ok: true });
  })
);

// ---- Membership management ----

router.delete(
  "/:teamId/members/:userId",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const teamId = Number(req.params.teamId);
    const targetId = Number(req.params.userId);
    const actorId = req.user!.sub;
    if (!(await hasTeamRole(teamId, actorId, ["owner", "captain"])))
      throw forbidden("Owner or captain only");

    const targetRole = await getMemberRole(teamId, targetId);
    if (!targetRole) throw notFound("Member not found");
    if (targetRole === "owner") throw badRequest("Cannot kick the owner");

    await execute(
      `DELETE FROM team_members WHERE team_id = :team AND user_id = :uid`,
      { team: teamId, uid: targetId }
    );
    await notify(targetId, "kicked_from_team", { team_id: teamId });
    res.json({ ok: true });
  })
);

router.post(
  "/:teamId/leave",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const teamId = Number(req.params.teamId);
    const userId = req.user!.sub;
    const role = await getMemberRole(teamId, userId);
    if (!role) throw badRequest("You are not on this team");
    if (role === "owner") throw badRequest("Owner must transfer ownership or disband the team");
    // Roster lock: free members cannot leave a locked roster; premium can.
    if ((await isTeamRosterLocked(teamId)) && !(await isPremium(userId)))
      throw badRequest("Roster is locked — only Premium members can leave during the lock period");
    await execute(
      `DELETE FROM team_members WHERE team_id = :team AND user_id = :uid`,
      { team: teamId, uid: userId }
    );
    res.json({ ok: true });
  })
);

// ---- Match history timeline (for profile charts) ----
// Chronological completed-match outcomes for a team. Winner resolution matches
// POTW: forfeits, then dispute-resolved winner, then agreed match_results.
router.get(
  "/:id/history",
  asyncHandler(async (req, res) => {
    const teamId = Number(req.params.id);
    const rows = await query<RowDataPacket>(
      `SELECT m.id AS match_id, m.completed_at, m.ladder_id,
              CASE
                WHEN m.forfeit_team_id IS NOT NULL THEN (m.forfeit_team_id <> :team)
                ELSE (COALESCE(
                  (SELECT d.resolved_winner_team_id FROM disputes d
                   WHERE d.match_id = m.id AND d.resolved_winner_team_id IS NOT NULL
                   ORDER BY d.id DESC LIMIT 1),
                  (SELECT r.winner_team_id FROM match_results r
                   WHERE r.match_id = m.id LIMIT 1)) = :team)
              END AS won
       FROM matches m
       WHERE m.status = 'completed'
         AND (m.challenger_team_id = :team OR m.challenged_team_id = :team)
       ORDER BY m.completed_at ASC
       LIMIT 200`,
      { team: teamId }
    );
    // Cumulative running record for direct charting.
    let wins = 0;
    let losses = 0;
    const history = rows.map((r) => {
      if (r.won) wins++;
      else losses++;
      return {
        match_id: r.match_id,
        completed_at: r.completed_at,
        won: !!r.won,
        wins,
        losses,
      };
    });
    res.json(history);
  })
);

// ---- Record reset (owner spends credits; season W/L only, not ELO) ----
router.post(
  "/:id/record-reset",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const teamId = Number(req.params.id);
    const userId = req.user!.sub;
    if (!(await hasTeamRole(teamId, userId, ["owner"])))
      throw forbidden("Only the team owner can reset the record");

    const season = await getActiveSeason();
    if (!season) throw badRequest("No active season to reset");

    await withTransaction(async (conn) => {
      await spendCredits(userId, COSTS.record_reset, "record_reset", `Reset season record for team ${teamId}`, conn);
      // Season W/L only — ratings are untouched.
      await conn.query(
        `UPDATE season_records SET wins = 0, losses = 0
         WHERE season_id = :s AND team_id = :t`,
        { s: season.id, t: teamId }
      );
      // Scope to the active season, same as the season_records reset above —
      // don't wipe live W/L on enrollments carried over from past seasons.
      await conn.query(
        `UPDATE ladder_teams SET wins = 0, losses = 0 WHERE team_id = :t AND season_id = :s`,
        { t: teamId, s: season.id }
      );
    });
    res.json({ ok: true, cost: COSTS.record_reset });
  })
);

export default router;
