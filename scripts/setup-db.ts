import { readFileSync } from "node:fs";
import postgres from "postgres";
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first.");
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });
await sql.unsafe(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
await sql.end();
console.log("Database ready.");
