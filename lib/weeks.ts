import { loadPeople } from "./data.ts";
import { db } from "./db.ts";
import { HISTORY_WEEKS, toSave, type SavedWeek } from "./score.ts";

const noTable = (e: unknown) => (e as { code?: string }).code === "42P01";

/** Settled weeks. Until the table is made there are none, and every week is worked out as before. */
export async function savedWeeks(): Promise<SavedWeek[]> {
  try {
    return [...await db()<SavedWeek[]>`select monday::text as monday, winners from weeks`];
  } catch (e) {
    if (noTable(e)) return [];
    throw e;
  }
}

/** Runs after each day's sync. A week is only ever saved once. */
export async function saveWeeks(): Promise<number> {
  const [{ people }, saved] = [await loadPeople(HISTORY_WEEKS * 7 + 14), await savedWeeks()];
  const due = toSave(people, saved), sql = db();
  try {
    for (const w of due) await sql`insert into weeks (monday, winners) values (${w.monday}, ${sql.json(w.winners)}) on conflict (monday) do nothing`;
  } catch (e) {
    if (noTable(e)) return 0;
    throw e;
  }
  return due.length;
}
