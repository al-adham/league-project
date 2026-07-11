import type { RowDataPacket } from "mysql2";
import { execute, query, withTransaction } from "../db/pool.js";
import { forfeitMatch } from "./matchResolution.js";
import { autoAdvanceExpiredVetos } from "./veto.js";
import { runPlayerOfWeek } from "./potw.js";
import { sweepDisputeVotes } from "./disputes.js";
import { notifyTeam } from "./notifications.js";

const RESULT_WINDOW_HOURS = 3;
const WARN_MINUTES = 30;
const TICK_MS = 60_000;

interface SweepMatchRow extends RowDataPacket {
  id: number;
  ladder_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
}

/**
 * Forfeit / cancel matches whose 3-hour result window has elapsed:
 *  - exactly one team submitted  -> the other forfeits (result_no_submit)
 *  - neither team submitted       -> double no-show, match cancelled
 * Matches without a scheduled_at have no window and are skipped.
 */
export async function sweepForfeits(): Promise<{ forfeited: number; cancelled: number }> {
  const due = await query<SweepMatchRow>(
    `SELECT id, ladder_id, challenger_team_id, challenged_team_id
     FROM matches
     WHERE status IN ('in_progress','awaiting_results')
       AND scheduled_at IS NOT NULL
       AND (scheduled_at + INTERVAL ${RESULT_WINDOW_HOURS} HOUR) <= NOW()`
  );

  let forfeited = 0;
  let cancelled = 0;
  for (const m of due) {
    await withTransaction(async (conn) => {
      const [matchRows] = await conn.query<SweepMatchRow[]>(
        `SELECT id, ladder_id, challenger_team_id, challenged_team_id
         FROM matches WHERE id = :id AND status IN ('in_progress','awaiting_results') FOR UPDATE`,
        { id: m.id }
      );
      const match = matchRows[0];
      if (!match) return; // resolved by another path meanwhile

      const [results] = await conn.query<RowDataPacket[]>(
        `SELECT submitting_team_id FROM match_results WHERE match_id = :id`,
        { id: m.id }
      );
      if (results.length >= 2) return; // resolver will handle

      if (results.length === 1) {
        const submitter = results[0].submitting_team_id as number;
        const noShow =
          submitter === match.challenger_team_id
            ? match.challenged_team_id
            : match.challenger_team_id;
        await forfeitMatch(conn, match, noShow, "result_no_submit");
        forfeited++;
      } else {
        await conn.query(
          `UPDATE matches SET status = 'cancelled', forfeit_type = 'no_show' WHERE id = :id`,
          { id: m.id }
        );
        await notifyTeam(match.challenger_team_id, "match_forfeited", { match_id: m.id, double_no_show: true }, undefined, conn);
        await notifyTeam(match.challenged_team_id, "match_forfeited", { match_id: m.id, double_no_show: true }, undefined, conn);
        cancelled++;
      }
    });
  }
  return { forfeited, cancelled };
}

/**
 * Warn teams ~30 minutes before their result window closes if they haven't
 * both submitted yet. The warning_sent flag guarantees exactly one warning
 * per match regardless of how many ticks fall inside the window.
 */
async function sweepWarnings(): Promise<void> {
  const due = await query<SweepMatchRow>(
    `SELECT id, challenger_team_id, challenged_team_id
     FROM matches
     WHERE status IN ('in_progress','awaiting_results')
       AND warning_sent = FALSE
       AND scheduled_at IS NOT NULL
       AND NOW() >= (scheduled_at + INTERVAL ${RESULT_WINDOW_HOURS * 60 - WARN_MINUTES} MINUTE)
       AND NOW() <  (scheduled_at + INTERVAL ${RESULT_WINDOW_HOURS} HOUR)`
  );
  for (const m of due) {
    // Claim the flag first so a crash mid-notify can't double-send next tick.
    const result = await query<RowDataPacket>(
      `SELECT 1 FROM matches WHERE id = :id AND warning_sent = FALSE`,
      { id: m.id }
    );
    if (result.length === 0) continue;
    await execute(`UPDATE matches SET warning_sent = TRUE WHERE id = :id`, { id: m.id });
    for (const teamId of [m.challenger_team_id, m.challenged_team_id]) {
      await notifyTeam(teamId, "result_submitted", {
        match_id: m.id,
        warning: `Submit results within ${WARN_MINUTES} minutes or forfeit`,
      });
    }
  }
}

let timer: NodeJS.Timeout | null = null;

/** Start the in-process background scheduler (idempotent). */
export function startScheduler(): void {
  if (timer) return;
  const tick = async () => {
    try {
      await sweepForfeits();
      await autoAdvanceExpiredVetos();
      await sweepWarnings();
      await sweepDisputeVotes();
      // Player of the Week runs on Mondays (idempotent per ISO week).
      if (new Date().getUTCDay() === 1) await runPlayerOfWeek();
      // Reset premium free double-XP allowance on the 1st of each month.
      if (new Date().getUTCDate() === 1)
        await query(
          `UPDATE users SET premium_double_xp_used = FALSE WHERE premium_double_xp_used = TRUE`
        );
    } catch (err) {
      console.error("[scheduler] tick failed:", err);
    }
  };
  timer = setInterval(tick, TICK_MS);
  // Don't keep the process alive solely for the scheduler.
  timer.unref?.();
  console.log(`⏱  Scheduler started (every ${TICK_MS / 1000}s)`);
}
