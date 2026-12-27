import { addDays } from "../dates.ts";
import type { DayRow } from "../types.ts";
import { call, getJson } from "./http.ts";
import type { OAuthConfig, Tokens } from "./oauth.ts";
import { withWorkouts, type Workout } from "./workouts.ts";

// Fitbit's own API closed in November 2026. Its data now comes from the Google Health API.
const HOST = process.env.FITBIT_API_HOST ?? "https://health.googleapis.com";
const SIGN_IN = process.env.FITBIT_API_HOST ?? "https://oauth2.googleapis.com";
const scope = (name: string) => `https://www.googleapis.com/auth/googlehealth.${name}.readonly`;
export const fitbitOAuth: OAuthConfig = {
  name: "fitbit",
  authorize: process.env.FITBIT_API_HOST ? `${HOST}/authorize` : "https://accounts.google.com/o/oauth2/v2/auth",
  token: `${SIGN_IN}/token`,
  scope: [scope("activity_and_fitness"), scope("sleep"), scope("health_metrics_and_measurements")].join(" "),
  // Without these two, Google leaves out the refresh token and access ends after an hour.
  extra: { access_type: "offline", prompt: "consent" },
  needsEveryScope: true, // Google lets people untick each one
};

type Civil = { year?: number; month?: number; day?: number };
const dayOf = (d?: Civil): string | null =>
  d?.year && d.month && d.day ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : null;
const civil = (day: string) => { const [year, month, date] = day.split("-").map(Number); return { date: { year, month, day: date } }; };
/** The person's own calendar date. Offsets come as seconds, like "-14400s". */
const localDate = (iso: string, offset = "0s", given?: { date?: Civil }) =>
  dayOf(given?.date) ?? new Date(Date.parse(iso) + (parseFloat(offset) || 0) * 1000).toISOString().slice(0, 10);

/** Google sends whole numbers as text. */
export function mapFitbit(raw: { steps: any[]; sleeps: any[]; rhr: any[]; hrv: any[] }): DayRow[] {
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day }).get(day)!;
  for (const p of raw.steps) {
    const day = dayOf(p.civilStartTime?.date);
    if (day && p.steps?.countSum != null) row(day).steps = Number(p.steps.countSum);
  }
  for (const { sleep: s } of raw.sleeps) {
    const mins = Number(s?.summary?.minutesAsleep ?? 0);
    if (!mins || s.metadata?.nap) continue;
    const r = row(localDate(s.interval.endTime, s.interval.endUtcOffset, s.interval.civilEndTime));
    r.sleep_minutes = Math.max(r.sleep_minutes ?? 0, mins);
  }
  for (const { dailyRestingHeartRate: h } of raw.rhr) {
    const day = dayOf(h?.date);
    if (day && h.beatsPerMinute != null) row(day).rhr = Number(h.beatsPerMinute);
  }
  for (const { dailyHeartRateVariability: h } of raw.hrv) {
    const day = dayOf(h?.date);
    if (day && h.averageHeartRateVariabilityMilliseconds != null) row(day).hrv = h.averageHeartRateVariabilityMilliseconds; // RMSSD
  }
  return [...rows.values()];
}

/** Google's exercise list also has travel, errands and rest in it. The shared rules already leave out walks. */
const NOT_EXERCISE = new Set(["BABY_CARRYING", "CHILDCARE", "COLD_PLUNGE", "CONTRAST_THERAPY", "DRIVING", "ESPORTS", "GROCERY_SHOPPING",
  "HOUSEHOLD_CHORES", "LAUNDRY", "MUSICAL_PERFORMANCE", "PAINTING", "PRANAYAMA", "SHOWERING", "TRAIN_TRAVEL"]);
export const fitbitWorkouts = (list: any[]): Workout[] => list.flatMap(({ exercise: e }) =>
  !e?.interval || NOT_EXERCISE.has(e.exerciseType) ? [] : [{
    kind: e.exerciseType ?? "",
    day: localDate(e.interval.startTime, e.interval.startUtcOffset, e.interval.civilStartTime),
    start: Date.parse(e.interval.startTime), end: Date.parse(e.interval.endTime),
    seconds: parseFloat(e.activeDuration) || null,
  }]);

const path = (type: string, what: string) => `${HOST}/v4/users/me/dataTypes/${type}/dataPoints:${what}`;
async function all(type: string, field: string, from: string, to: string, token: string) {
  const out: any[] = [];
  let next: string | undefined;
  for (let page = 0; page < 20; page++) { // sleep and exercise come 25 at a time
    const q = new URLSearchParams({ filter: `${field} >= "${from}" AND ${field} < "${to}"`, ...(next && { pageToken: next }) });
    const j = await getJson(`${path(type, "reconcile")}?${q}`, token);
    out.push(...(j?.dataPoints ?? []));
    next = j?.nextPageToken;
    if (!next) break;
  }
  return out;
}
async function dailySteps(from: string, to: string, token: string) {
  const res = await call(path("steps", "dailyRollUp"), {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ range: { start: civil(from), end: civil(to) } }), // 90 days at most, and the end isn't included
  });
  return (await res.json())?.rollupDataPoints ?? [];
}
export async function fetchFitbit(token: string, from: string, today: string): Promise<DayRow[]> {
  // Sessions can start or end on another date in UTC, so ask for a little more and cut it to size after.
  const start = addDays(from, -1), to = addDays(today, 1), utc = "T00:00:00Z";
  const [steps, sleeps, exercise, rhr, hrv] = await Promise.all([
    dailySteps(from, to, token),
    all("sleep", "sleep.interval.end_time", start + utc, addDays(to, 1) + utc, token),
    all("exercise", "exercise.interval.civil_start_time", from, to, token),
    all("daily-resting-heart-rate", "daily_resting_heart_rate.date", from, to, token),
    all("daily-heart-rate-variability", "daily_heart_rate_variability.date", from, to, token),
  ]);
  const rows = mapFitbit({ steps, sleeps, rhr, hrv }).filter((r) => r.day >= from && r.day <= today);
  return withWorkouts(rows, fitbitWorkouts(exercise), from, today);
}
/** The refresh token, because the other one has usually run out by the time someone disconnects. */
export const revokeFitbit = (t: Tokens) => fetch(`${SIGN_IN}/revoke`, {
  method: "POST", body: new URLSearchParams({ token: t.refresh }), signal: AbortSignal.timeout(8000) });
