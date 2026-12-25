import { addDays } from "../dates.ts";
import type { DayRow } from "../types.ts";
import { getJson } from "./http.ts";
import type { OAuthConfig } from "./oauth.ts";
import { everyDay, optional, withWorkouts, workoutMinutes } from "./workouts.ts";

const HOST = process.env.WHOOP_API_HOST ?? "https://api.prod.whoop.com";
export const whoopOAuth: OAuthConfig = {
  name: "whoop",
  authorize: `${HOST}/oauth/oauth2/auth`,
  token: `${HOST}/oauth/oauth2/token`,
  scope: "offline read:cycles read:sleep read:recovery read:workout",
};

/** Local calendar date of an instant, given an offset such as "-04:00". */
export function localDay(iso: string, offset = "+00:00", addHours = 0): string {
  const m = /^([+-])(\d\d):?(\d\d)$/.exec(offset);
  const mins = m ? (m[1] === "-" ? -1 : 1) * (+m[2]! * 60 + +m[3]!) : 0;
  return new Date(Date.parse(iso) + (mins + addHours * 60) * 60_000).toISOString().slice(0, 10);
}

type Raw = { cycles: any[]; sleeps: any[]; recoveries: any[] };

export function mapWhoop({ cycles, sleeps, recoveries }: Raw): DayRow[] {
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day }).get(day)!;
  const dayOfSleep = new Map<string, string>();
  const dayOfCycle = new Map<string, string>();

  for (const c of cycles) {
    // A cycle can open at bedtime the evening before or at wake-up. Ten hours in lands on the day it covers either way.
    const day = localDay(c.start, c.timezone_offset, 10);
    dayOfCycle.set(String(c.id), day);
    if (c.step_count != null) row(day).steps = Math.max(row(day).steps ?? 0, c.step_count);
  }
  for (const s of sleeps) {
    if (s.nap || s.score_state !== "SCORED") continue;
    const day = localDay(s.end, s.timezone_offset);
    dayOfSleep.set(String(s.id), day);
    const g = s.score?.stage_summary ?? {};
    const ms = (g.total_light_sleep_time_milli ?? 0) + (g.total_slow_wave_sleep_time_milli ?? 0) + (g.total_rem_sleep_time_milli ?? 0);
    if (ms > 0) row(day).sleep_minutes = Math.max(row(day).sleep_minutes ?? 0, Math.round(ms / 60_000));
  }
  for (const r of recoveries) {
    const day = dayOfSleep.get(String(r.sleep_id)) ?? dayOfCycle.get(String(r.cycle_id));
    if (!day || r.score_state !== "SCORED") continue;
    row(day).hrv = r.score?.hrv_rmssd_milli ?? null;
    row(day).rhr = r.score?.resting_heart_rate ?? null;
  }
  return [...rows.values()];
}

async function all(path: string, from: string, token: string) {
  const out: any[] = [];
  let next: string | undefined;
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ start: `${from}T00:00:00.000Z`, limit: "25", ...(next && { nextToken: next }) });
    const j = await getJson(`${HOST}/developer${path}?${q}`, token);
    out.push(...(j?.records ?? []));
    next = j?.next_token;
    if (!next) break;
  }
  return out;
}
export const whoopWorkouts = (list: any[]) => workoutMinutes(list.map((w) => ({
  kind: w.sport_name ?? "", day: localDay(w.start, w.timezone_offset), start: Date.parse(w.start), end: Date.parse(w.end),
})));
export async function fetchWhoop(token: string, from: string, today: string): Promise<DayRow[]> {
  const start = addDays(from, -1);
  const [cycles, sleeps, recoveries, workouts] = await Promise.all([
    all("/v2/cycle", start, token), all("/v2/activity/sleep", start, token), all("/v2/recovery", start, token),
    optional("whoop workouts", all("/v2/activity/workout", start, token)),
  ]);
  return withWorkouts(mapWhoop({ cycles, sleeps, recoveries }), workouts && everyDay(whoopWorkouts(workouts), from, today));
}
export const revokeWhoop = (token: string) =>
  fetch(`${HOST}/developer/v2/user/access`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
