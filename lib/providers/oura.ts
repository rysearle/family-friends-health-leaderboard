import { addDays } from "../dates.ts";
import type { DayRow } from "../types.ts";
import { getJson } from "./http.ts";
import type { OAuthConfig } from "./oauth.ts";
import { everyDay, optional, withWorkouts, workoutMinutes } from "./workouts.ts";

const HOST = process.env.OURA_API_HOST ?? "https://api.ouraring.com";
export const ouraOAuth: OAuthConfig = {
  name: "oura",
  authorize: "https://cloud.ouraring.com/oauth/authorize",
  token: `${HOST}/oauth/token`,
  scope: "personal daily workout",
};

export function mapOura(raw: { activity: any[]; sleeps: any[] }): DayRow[] {
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day }).get(day)!;
  for (const a of raw.activity) if (a.steps != null) row(a.day).steps = a.steps;
  for (const s of raw.sleeps) {
    if (s.type !== "long_sleep" || !s.total_sleep_duration) continue; // skips naps and rest
    const mins = Math.round(s.total_sleep_duration / 60);
    const r = row(s.day);
    if ((r.sleep_minutes ?? 0) >= mins) continue;
    r.sleep_minutes = mins;
    r.hrv = s.average_hrv ?? null;
    r.rhr = s.lowest_heart_rate ?? null; // the number Oura shows as resting heart rate
  }
  return [...rows.values()];
}

async function all(path: string, from: string, to: string, token: string) {
  const out: any[] = [];
  let next: string | undefined;
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ start_date: from, end_date: to, ...(next && { next_token: next }) });
    const j = await getJson(`${HOST}/v2/usercollection/${path}?${q}`, token);
    out.push(...(j?.data ?? []));
    next = j?.next_token;
    if (!next) break;
  }
  return out;
}
export const ouraWorkouts = (list: any[]) => workoutMinutes(list.map((w) => ({
  kind: w.activity ?? "", day: w.day, start: Date.parse(w.start_datetime), end: Date.parse(w.end_datetime),
})));
export async function fetchOura(token: string, from: string, today: string): Promise<DayRow[]> {
  const to = addDays(today, 1);
  const [activity, sleeps, workouts] = await Promise.all([
    all("daily_activity", from, to, token), all("sleep", from, to, token),
    optional("oura workouts", all("workout", from, to, token)),
  ]);
  return withWorkouts(mapOura({ activity, sleeps }), workouts && everyDay(ouraWorkouts(workouts), from, today));
}
export const revokeOura = (token: string) =>
  fetch(`${HOST}/oauth/revoke?access_token=${encodeURIComponent(token)}`, { method: "POST", signal: AbortSignal.timeout(8000) });
