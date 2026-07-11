import mysql from "mysql2/promise";
import { env } from "../env.js";
import { schemaStatements } from "./schema.js";

// Errors that are safe to ignore on re-run (idempotency for indexes, columns,
// constraints). Because MySQL has no "ADD COLUMN IF NOT EXISTS" before 8.0.x in
// a portable way, additive ALTERs are written plainly and their "already exists"
// errors are swallowed here, keeping `npm run migrate` re-runnable.
const IGNORABLE = new Set([
  "ER_DUP_KEYNAME", // index already exists
  "ER_TABLE_EXISTS_ERROR", // table already exists
  "ER_DUP_FIELDNAME", // column already exists (ADD COLUMN re-run)
  "ER_CANT_DROP_FIELD_OR_KEY", // drop column/key that's already gone
  "ER_FK_DUP_NAME", // foreign key constraint name already exists
  "ER_DUP_KEY", // duplicate unique key
  "ER_CANT_CREATE_TABLE", // usually a duplicate FK on re-run of a CREATE
]);

async function migrate() {
  // First connect without a database to ensure it exists.
  const root = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: false,
  });
  await root.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await root.end();

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
  });

  console.log(`Running ${schemaStatements.length} schema statements...`);
  for (const stmt of schemaStatements) {
    try {
      await conn.query(stmt);
    } catch (err: unknown) {
      const code = (err as { code?: string }).code ?? "";
      if (IGNORABLE.has(code)) {
        // expected on repeat runs
      } else {
        console.error("Failed statement:\n", stmt.slice(0, 120), "\n", err);
        await conn.end();
        process.exit(1);
      }
    }
  }
  await conn.end();
  console.log("✅ Migration complete.");
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});
