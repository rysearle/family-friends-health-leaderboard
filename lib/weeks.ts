import { loadPeople } from "./data.ts";
import { db } from "./db.ts";
import { HISTORY_WEEKS, toSave, type SavedWeek } from "./score.ts";

/** A pod's settled weeks. */
export async function savedWeeks(podId: string): Promise<SavedWeek[]> {
  return [...await db()<SavedWeek[]>`select monday::text as monday, winners from pod_weeks where pod_id = ${podId}`];
}

/** Runs after each day's sync, for every pod. A week is only ever saved once. */
export async function saveWeeks(): Promise<number> {
  const sql = db();
  let n = 0;
  for (const { id } of await sql<{ id: string }[]>`select id from pods`) {
    const { people } = await loadPeople(id, HISTORY_WEEKS * 7 + 14);
    const due = toSave(people, await savedWeeks(id));
    for (const w of due) await sql`insert into pod_weeks (pod_id, monday, winners) values (${id}, ${w.monday}, ${sql.json(w.winners)}) on conflict do nothing`;
    n += due.length;
  }
  return n;
}
