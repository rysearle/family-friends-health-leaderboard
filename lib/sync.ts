import { randomUUID } from "node:crypto";
import { decrypt, encrypt } from "./crypto.ts";
import { addDays, todayIn } from "./dates.ts";
import { db } from "./db.ts";
import { fetchGarmin } from "./providers/garmin.ts";
import { ReconnectError } from "./providers/http.ts";
import { refreshTokens, type Tokens } from "./providers/oauth.ts";
import { fetchOura, ouraOAuth, revokeOura } from "./providers/oura.ts";
import { fetchWhoop, revokeWhoop, whoopOAuth } from "./providers/whoop.ts";
import type { DayRow, ProviderName } from "./types.ts";

export type Secret = Tokens | { apiKey: string } | { keyHash: string; workoutsKeyHash?: string };
export const HISTORY_DAYS = 40;
const RECENT_DAYS = 4; // devices upload late, so look back a little every time

export async function saveConnection(memberId: string, provider: ProviderName, secret: Secret) {
  const enc = encrypt(secret, memberId);
  await db().begin(async (tx) => {
    // Clears the old device's numbers, because baselines from two devices don't mix.
    await tx`delete from daily where member_id = ${memberId}
      and not exists (select 1 from connections where member_id = ${memberId} and provider = ${provider})`;
    await tx`insert into connections (member_id, provider, secret) values (${memberId}, ${provider}, ${enc})
      on conflict (member_id) do update set provider = excluded.provider, secret = excluded.secret,
        last_synced_at = null, last_attempt_at = null, error = null, lock_id = null, lock_until = null`;
  });
}

export async function removeConnection(memberId: string) {
  const [c] = await db()`delete from connections where member_id = ${memberId} returning provider, secret`;
  await db()`delete from daily where member_id = ${memberId}`;
  if (!c || c.provider === "garmin" || c.provider === "apple") return;
  try {
    const { access } = decrypt<Tokens>(c.secret, memberId);
    await (c.provider === "whoop" ? revokeWhoop : revokeOura)(access);
  } catch { /* our copy is already gone, which is what matters */ }
}

export async function syncMember(memberId: string): Promise<"ok" | "busy" | "failed"> {
  const sql = db();
  const lock = randomUUID();
  // WHOOP cancels the old refresh token on every refresh, so two syncs at once would lock the person out.
  const [c] = await sql`
    update connections c set lock_id = ${lock}, lock_until = now() + interval '2 minutes', last_attempt_at = now()
    from members m
    where m.id = c.member_id and c.member_id = ${memberId} and c.provider <> 'apple' and (c.lock_until is null or c.lock_until < now())
    returning c.provider, c.secret, c.last_synced_at, m.timezone`;
  if (!c) return "busy";

  try {
    const today = todayIn(c.timezone);
    const from = addDays(today, -(c.last_synced_at ? Math.max(RECENT_DAYS, daysSince(c.last_synced_at) + 2) : HISTORY_DAYS));
    let rows: DayRow[];
    if (c.provider === "garmin") {
      rows = await fetchGarmin(decrypt<{ apiKey: string }>(c.secret, memberId).apiKey, from, today);
    } else {
      const config = c.provider === "whoop" ? whoopOAuth : ouraOAuth;
      let t = decrypt<Tokens>(c.secret, memberId);
      if (t.expiresAt < Date.now() + 120_000) {
        t = await refreshTokens(config, t);
        // Store it before anything else can fail.
        await sql`update connections set secret = ${encrypt(t, memberId)} where member_id = ${memberId} and lock_id = ${lock}`;
      }
      rows = await (c.provider === "whoop" ? fetchWhoop : fetchOura)(t.access, from, today);
    }
    await sql.begin(async (tx) => {
      // If they disconnected or reconnected meanwhile, this lock is gone and the result is dropped.
      const held = await tx`select 1 from connections where member_id = ${memberId} and lock_id = ${lock} for update`;
      if (!held.length) return;
      for (const r of rows) await tx`
        insert into daily (member_id, day, steps, workout_minutes, long_workouts, sleep_minutes, hrv, rhr)
        values (${memberId}, ${r.day}, ${r.steps ?? null}, ${r.workout_minutes ?? null}, ${r.long_workouts ?? null}, ${r.sleep_minutes ?? null}, ${r.hrv ?? null}, ${r.rhr ?? null})
        on conflict (member_id, day) do update set
          steps = coalesce(excluded.steps, daily.steps), workout_minutes = coalesce(excluded.workout_minutes, daily.workout_minutes),
          long_workouts = coalesce(excluded.long_workouts, daily.long_workouts),
          sleep_minutes = coalesce(excluded.sleep_minutes, daily.sleep_minutes),
          hrv = coalesce(excluded.hrv, daily.hrv), rhr = coalesce(excluded.rhr, daily.rhr)`;
      await tx`update connections set last_synced_at = now(), error = null, lock_id = null, lock_until = null where member_id = ${memberId}`;
    });
    return "ok";
  } catch (e) {
    const error = e instanceof ReconnectError ? "reconnect" : "temporary";
    console.error(`sync failed: ${c.provider}: ${e instanceof Error ? e.message : "unknown"}`);
    await sql`update connections set error = ${error}, lock_id = null, lock_until = null where member_id = ${memberId} and lock_id = ${lock}`;
    return "failed";
  }
}
const daysSince = (d: Date) => Math.floor((Date.now() - d.getTime()) / 86_400_000);

/** Syncs whoever hasn't been tried in `olderThanMinutes`. With `forMember`, only them and the people they share a pod with. */
export async function syncStale(olderThanMinutes: number, forMember?: string) {
  const sql = db();
  const due = await sql`select member_id from connections
    where provider <> 'apple' -- an iPhone sends its own data
      and (last_attempt_at is null or last_attempt_at < now() - ${olderThanMinutes} * interval '1 minute')
      ${forMember ? sql`and (member_id = ${forMember} or member_id in (select b.member_id from pod_members a join pod_members b on b.pod_id = a.pod_id where a.member_id = ${forMember}))` : sql``}`;
  return Promise.all(due.map((d) => syncMember(d.member_id)));
}
