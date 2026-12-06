import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool, query, queryOne, withTransaction } from "../db/pool.js";
import { isTeamPremium } from "./premium.js";
import { finalizeMatch } from "./matchResolution.js";
import { notifyTeam } from "./notifications.js";
import { opponentOf } from "./matchSides.js";

const VOTE_WINDOW_HOURS = 24;
const VOTE_MAJORITY = 0.6;
const MIN_VOTER_MATCHES = 10;
const MAX_VOTER_DISPUTES = 3;

/** Pure: does a tally reach the majority threshold for a decisive result? */
export function tallyOutcome(
  challengerVotes: number,
  challengedVotes: number
): "challenger" | "challenged" | "inconclusive" {
  const total = challengerVotes + challengedVotes;
  if (total === 0) return "inconclusive";
  if (challengerVotes / total > VOTE_MAJORITY) return "challenger";
  if (challengedVotes / total > VOTE_MAJORITY) return "challenged";
  return "inconclusive";
}

/**
 * Create an enriched dispute ticket. Premium matches go straight to staff
 * review; standard matches open a 24h community vote. Returns the dispute id.
 */
export async function createDispute(
  conn: PoolConnection,
  matchId: number,
  filedByTeamId: number,
  filedByUserId: number,
  reason: string,
  proofUrl: string | null
): Promise<number> {
  const [matchRows] = await conn.query<RowDataPacket[]>(
    `SELECT challenger_team_id, challenged_team_id FROM matches WHERE id = :id`,
    { id: matchId }
  );
  const match = matchRows[0];
  const premium =
    match &&
    ((await isTeamPremium(match.challenger_team_id)) ||
      (await isTeamPremium(match.challenged_team_id)));
  const priority = premium ? "premium" : "standard";
  const status = premium ? "reviewing" : "voting";

  const [result] = await conn.query<import("mysql2").ResultSetHeader>(
    `INSERT INTO disputes
       (match_id, filed_by_team_id, filed_by_user_id, reason, proof_url,
        status, priority, vote_deadline)
     VALUES (:m, :team, :user, :reason, :proof, :status, :priority,
             CASE WHEN :isStd THEN (NOW() + INTERVAL ${VOTE_WINDOW_HOURS} HOUR) ELSE NULL END)`,
    {
      m: matchId,
      team: filedByTeamId,
      user: filedByUserId,
      reason,
      proof: proofUrl,
      status,
      priority,
      isStd: premium ? 0 : 1,
    }
  );
  const id = result.insertId;
  await conn.query(
    `UPDATE disputes SET ticket_number = :tn WHERE id = :id`,
    { tn: `DISP-${new Date().getFullYear()}-${String(id).padStart(5, "0")}`, id }
  );
  return id;
}

/** Whether a user is a trusted voter (enough matches, few disputes). */
export async function canVote(userId: number): Promise<boolean> {
  const row = await queryOne<RowDataPacket>(
    `SELECT (total_wins + total_losses) AS played, total_disputes FROM users WHERE id = :u`,
    { u: userId }
  );
  if (!row) return false;
  return (
    (row.played as number) >= MIN_VOTER_MATCHES &&
    (row.total_disputes as number) < MAX_VOTER_DISPUTES
  );
}

/** Anonymous vote tally for a dispute, plus the requester's own vote/eligibility. */
export async function voteTally(
  disputeId: number,
  viewerId?: number
): Promise<{
  dispute_id: number;
  challenger_votes: number;
  challenged_votes: number;
  total: number;
  my_vote: number | null;
  can_vote: boolean;
}> {
  const dispute = await queryOne<RowDataPacket>(
    `SELECT d.id, m.challenger_team_id, m.challenged_team_id
     FROM disputes d JOIN matches m ON m.id = d.match_id WHERE d.id = :id`,
    { id: disputeId }
  );
  const rows = await query<RowDataPacket>(
    `SELECT voted_for_team_id, COUNT(*) AS c FROM dispute_votes
     WHERE dispute_id = :id GROUP BY voted_for_team_id`,
    { id: disputeId }
  );
  let challenger = 0;
  let challenged = 0;
  for (const r of rows) {
    if (r.voted_for_team_id === dispute?.challenger_team_id) challenger = r.c as number;
    else if (r.voted_for_team_id === dispute?.challenged_team_id) challenged = r.c as number;
  }
  let myVote: number | null = null;
  let eligible = false;
  if (viewerId) {
    const mine = await queryOne<RowDataPacket>(
      `SELECT voted_for_team_id FROM dispute_votes WHERE dispute_id = :id AND voter_user_id = :u`,
      { id: disputeId, u: viewerId }
    );
    myVote = (mine?.voted_for_team_id as number) ?? null;
    eligible = await canVote(viewerId);
  }
  return {
    dispute_id: disputeId,
    challenger_votes: challenger,
    challenged_votes: challenged,
    total: challenger + challenged,
    my_vote: myVote,
    can_vote: eligible,
  };
}

/**
 * Resolve a dispute in favour of a team: finalize the match, mark the dispute
 * resolved, and adjust per-player dispute records for the listed lineups.
 */
export async function resolveDispute(
  disputeId: number,
  winnerTeamId: number,
  resolverUserId: number | null,
  resolution: string
): Promise<void> {
  await withTransaction(async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM disputes WHERE id = :id FOR UPDATE`,
      { id: disputeId }
    );
    const dispute = rows[0];
    if (!dispute) throw new Error("Dispute not found");
    if (dispute.status === "resolved") return;

    const [matchRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM matches WHERE id = :id FOR UPDATE`,
      { id: dispute.match_id }
    );
    const match = matchRows[0];
    const loserTeamId = opponentOf(match as never, winnerTeamId);

    // completed_at is only ever set by finalizeMatch, so it marks a match whose
    // ratings/records were already applied (e.g. a dispute filed on a completed
    // match before that was blocked). Never apply them twice — just restore
    // the completed status.
    if (match.completed_at == null)
      await finalizeMatch(conn, match as never, winnerTeamId, loserTeamId);
    else if (match.status !== "completed")
      await conn.query(`UPDATE matches SET status = 'completed' WHERE id = :id`, {
        id: match.id,
      });

    await conn.query(
      `UPDATE disputes SET status = 'resolved', resolution = :res,
          resolved_by = :by, resolved_winner_team_id = :win WHERE id = :id`,
      { res: resolution, by: resolverUserId, win: winnerTeamId, id: disputeId }
    );

    // Per-player dispute records: winners get a dispute win, losers a loss.
    await conn.query(
      `UPDATE users u JOIN match_players mp ON mp.user_id = u.id
       SET u.dispute_wins = u.dispute_wins + 1, u.total_disputes = u.total_disputes + 1
       WHERE mp.match_id = :m AND mp.team_id = :t`,
      { m: dispute.match_id, t: winnerTeamId }
    );
    await conn.query(
      `UPDATE users u JOIN match_players mp ON mp.user_id = u.id
       SET u.dispute_losses = u.dispute_losses + 1, u.total_disputes = u.total_disputes + 1
       WHERE mp.match_id = :m AND mp.team_id = :t`,
      { m: dispute.match_id, t: loserTeamId }
    );

    await notifyTeam(winnerTeamId, "match_disputed", { match_id: dispute.match_id, resolved: true, won: true }, undefined, conn);
    await notifyTeam(loserTeamId, "match_disputed", { match_id: dispute.match_id, resolved: true, won: false }, undefined, conn);
  });
}

/**
 * Sweep community-vote disputes whose window has closed: resolve by >60%
 * majority, otherwise escalate to admin. Called by the scheduler.
 */
export async function sweepDisputeVotes(): Promise<{ resolved: number; escalated: number }> {
  const due = await query<RowDataPacket>(
    `SELECT d.id, m.challenger_team_id, m.challenged_team_id
     FROM disputes d JOIN matches m ON m.id = d.match_id
     WHERE d.status = 'voting' AND d.vote_deadline IS NOT NULL AND d.vote_deadline <= NOW()`
  );
  let resolved = 0;
  let escalated = 0;
  for (const d of due) {
    const tally = await voteTally(d.id as number);
    const outcome = tallyOutcome(tally.challenger_votes, tally.challenged_votes);
    if (outcome === "inconclusive") {
      await pool.query(`UPDATE disputes SET status = 'escalated' WHERE id = :id`, { id: d.id });
      escalated++;
    } else {
      const winner =
        outcome === "challenger" ? d.challenger_team_id : d.challenged_team_id;
      await resolveDispute(d.id as number, winner as number, null, "Resolved by community vote");
      resolved++;
    }
  }
  return { resolved, escalated };
}
