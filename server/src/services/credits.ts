import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool, queryOne, withTransaction } from "../db/pool.js";
import { badRequest } from "../util/http.js";
import type { CreditTxType } from "@shared/types.js";

// Configurable credit costs (admin-tunable in a fuller build).
export const COSTS = {
  username_change: 25,
  record_reset: 100,
  double_xp: 15,
  escalation: 2,
} as const;

/** Pure: can this balance cover the cost (no negative balances allowed)? */
export function canAfford(balance: number, cost: number): boolean {
  return balance >= cost && cost >= 0;
}

/** Current credit balance for a user. */
export async function getBalance(userId: number): Promise<number> {
  const row = await queryOne<RowDataPacket>(`SELECT credits FROM users WHERE id = :u`, {
    u: userId,
  });
  return (row?.credits as number) ?? 0;
}

/** Add credits and write a ledger row (positive amount). */
export async function grantCredits(
  userId: number,
  amount: number,
  type: CreditTxType,
  note: string,
  referenceId?: number
): Promise<void> {
  await withTransaction(async (conn) => {
    await conn.query(`UPDATE users SET credits = credits + :a WHERE id = :u`, {
      a: amount,
      u: userId,
    });
    await writeLedger(conn, userId, amount, type, note, referenceId);
  });
}

/**
 * Spend credits atomically. Throws 400 when the balance is insufficient.
 * Writes a negative ledger row. Runs in its own transaction unless a conn is
 * supplied (so it can join a larger operation, e.g. username change).
 */
export async function spendCredits(
  userId: number,
  amount: number,
  type: CreditTxType,
  note: string,
  conn?: PoolConnection,
  referenceId?: number
): Promise<void> {
  const run = async (c: PoolConnection) => {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT credits FROM users WHERE id = :u FOR UPDATE`,
      { u: userId }
    );
    const balance = (rows[0]?.credits as number) ?? 0;
    if (balance < amount)
      throw badRequest(`Insufficient credits: need ${amount}, have ${balance}`);
    await c.query(`UPDATE users SET credits = credits - :a WHERE id = :u`, { a: amount, u: userId });
    await writeLedger(c, userId, -amount, type, note, referenceId);
  };
  if (conn) return run(conn);
  return withTransaction(run);
}

async function writeLedger(
  conn: PoolConnection,
  userId: number,
  amount: number,
  type: CreditTxType,
  note: string,
  referenceId?: number
): Promise<void> {
  await conn.query(
    `INSERT INTO credit_transactions (user_id, amount, type, note, reference_id)
     VALUES (:u, :a, :type, :note, :ref)`,
    { u: userId, a: amount, type, note, ref: referenceId ?? null }
  );
}

/** Recent ledger entries for display. */
export async function listTransactions(userId: number): Promise<RowDataPacket[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM credit_transactions WHERE user_id = :u ORDER BY created_at DESC LIMIT 50`,
    { u: userId }
  );
  return rows;
}
