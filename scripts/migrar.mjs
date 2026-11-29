// Aplica db/schema.sql en la base de Neon de DATABASE_URL.
// Uso: node --env-file=.env.local scripts/migrar.mjs
import { readFileSync } from "node:fs";
import { Pool } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL (ponla en .env.local)");
  process.exit(1);
}

const sql = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
const pool = new Pool({ connectionString: url });
try {
  await pool.query(sql);
  const { rows } = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  console.log("Esquema aplicado. Tablas:", rows.map((r) => r.table_name).join(", "));
} finally {
  await pool.end();
}
