import postgres from "postgres";
import { env } from "./env.ts";

const g = globalThis as unknown as { _sql?: postgres.Sql };
/** prepare:false keeps this working behind poolers such as Neon's. */
export const db = () => (g._sql ??= postgres(env("DATABASE_URL"), { prepare: false, max: 3, idle_timeout: 20 }));
