import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { env } from "../env.js";

export const pool: Pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: true,
  dateStrings: true,
});

/** Query returning typed rows. */
type Params = Record<string, unknown> | unknown[];

export async function query<T extends RowDataPacket>(
  sql: string,
  params?: Params
): Promise<T[]> {
  const [rows] = await pool.query<T[]>(sql, params as never);
  return rows;
}

/** Query returning a single row or null. */
export async function queryOne<T extends RowDataPacket>(
  sql: string,
  params?: Params
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Execute INSERT/UPDATE/DELETE, returning the result header. */
export async function execute(
  sql: string,
  params?: Params
): Promise<ResultSetHeader> {
  const [result] = await pool.execute<ResultSetHeader>(sql, params as never);
  return result;
}

/** Run a function inside a transaction. */
export async function withTransaction<T>(
  fn: (conn: mysql.PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
