import type { PoolConnection } from "mysql2/promise";
import type { RowDataPacket } from "mysql2";
import { execute, pool } from "../db/pool.js";
import { broadcastToUser } from "../ws.js";
import type { NotificationType } from "@shared/types.js";

interface UserIdRow extends RowDataPacket {
  user_id: number;
}

/** Insert a notification for one user and push it over WS if connected. */
export async function notify(
  userId: number,
  type: NotificationType,
  payload: Record<string, unknown> = {},
  conn?: PoolConnection
): Promise<void> {
  const runner = conn ?? pool;
  await runner.execute(
    `INSERT INTO notifications (user_id, type, payload) VALUES (:userId, :type, :payload)`,
    { userId, type, payload: JSON.stringify(payload) }
  );
  broadcastToUser(userId, { kind: "notification", type, payload });
}

/**
 * Notify every member of a team. Pass `conn` when calling from inside a
 * transaction that holds locks on `users` rows (e.g. finalizeMatch) — otherwise
 * the notification INSERT's FK check on those rows would deadlock across
 * connections.
 */
export async function notifyTeam(
  teamId: number,
  type: NotificationType,
  payload: Record<string, unknown> = {},
  excludeUserId?: number,
  conn?: PoolConnection
): Promise<void> {
  const runner = conn ?? pool;
  const [members] = await runner.query<UserIdRow[]>(
    `SELECT user_id FROM team_members WHERE team_id = :teamId`,
    { teamId }
  );
  // Within a transaction, insert sequentially on the single connection.
  for (const m of members) {
    if (m.user_id !== excludeUserId) await notify(m.user_id, type, payload, conn);
  }
}

export async function markRead(notificationId: number, userId: number) {
  await execute(
    `UPDATE notifications SET is_read = TRUE WHERE id = :id AND user_id = :userId`,
    { id: notificationId, userId }
  );
}

export async function markAllRead(userId: number) {
  await execute(
    `UPDATE notifications SET is_read = TRUE WHERE user_id = :userId`,
    { userId }
  );
}
