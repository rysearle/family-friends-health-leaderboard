import { decrypt, hash, randomToken, safeEqual } from "./crypto.ts";
import { addDays, todayIn } from "./dates.ts";
import { db } from "./db.ts";
import { appMetrics, AppleInputError, explain, mapApple, tidyNames } from "./providers/apple.ts";
import { saveConnection } from "./sync.ts";
import type { DayRow } from "./types.ts";

/** Only a fingerprint of the key is kept. The member's id at the front finds the row to check it against. */
export async function newAppleKey(memberId: string): Promise<string> {
  const token = randomToken();
  await saveConnection(memberId, "apple", { keyHash: hash(token) });
  return `${memberId}.${token}`;
}

export async function receiveApple(key: string, read: () => Promise<Record<string, unknown>>): Promise<string | null> {
  const [memberId, token] = key.split(".");
  if (!token || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(memberId ?? "")) return null;
  const sql = db();
  const [c] = await sql`select c.secret, m.timezone from connections c join members m on m.id = c.member_id
    where c.member_id = ${memberId!} and c.provider = 'apple'`;
  if (!c || !safeEqual(decrypt<{ keyHash: string }>(c.secret, memberId!).keyHash, hash(token))) return null;

  const today = todayIn(c.timezone);
  const earliest = addDays(today, -45), body = tidyNames(await read());
  const rows = mapApple(body, earliest, addDays(today, 1));
  if (!rows.length) {
    // Export apps send a test when they connect, and an empty update when nothing is new. Both are fine.
    if (appMetrics(body) || ["data", "test", "kind", "rows"].some((k) => k in body)) return "Connected. There was nothing new to save this time.";
    throw new AppleInputError(explain(body, earliest));
  }
  const saved = await sql.begin(async (tx) => {
    // A new key or a disconnect while this was being read means it no longer counts.
    const held = await tx`select 1 from connections where member_id = ${memberId!} and secret = ${c.secret} for update`;
    if (!held.length) return false;
    const list = rows.map((r) => ({ day: r.day, steps: r.steps ?? null, sleep_minutes: r.sleep_minutes ?? null, hrv: r.hrv ?? null, rhr: r.rhr ?? null }));
    // "The last 7 days" starts part-way through a day, so steps and sleep never go down.
    await tx`insert into daily (member_id, day, steps, sleep_minutes, hrv, rhr)
      select ${memberId!}::uuid, x.day::date, x.steps, x.sleep_minutes, x.hrv, x.rhr
      from jsonb_to_recordset(${tx.json(list)}) as x(day text, steps int, sleep_minutes int, hrv real, rhr real)
      on conflict (member_id, day) do update set
        steps = greatest(excluded.steps, daily.steps), sleep_minutes = greatest(excluded.sleep_minutes, daily.sleep_minutes),
        hrv = coalesce(excluded.hrv, daily.hrv), rhr = coalesce(excluded.rhr, daily.rhr)`;
    await tx`update connections set last_synced_at = now(), error = null where member_id = ${memberId!}`;
    return true;
  });
  return saved ? summary(rows) : null;
}

function summary(rows: DayRow[]): string {
  const days = (f: keyof DayRow, one: string) => {
    const n = rows.filter((r) => r[f] != null).length;
    return n ? `${n} ${one}${n === 1 ? "" : "s"}` : "nothing sent";
  };
  return `Saved to the leaderboard.\nSteps: ${days("steps", "day")}\nSleep: ${days("sleep_minutes", "night")}\nHRV: ${days("hrv", "day")}\nResting heart rate: ${days("rhr", "day")}`;
}
