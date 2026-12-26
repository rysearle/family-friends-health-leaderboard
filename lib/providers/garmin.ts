import { chunks } from "../dates.ts";
import type { DayRow } from "../types.ts";
import { call, getJson } from "./http.ts";
import { everyDay, optional, withWorkouts, workoutMinutes } from "./workouts.ts";

const HOST = process.env.GARMIN_API_HOST ?? "https://personal.connectapi.garmin.com";

/** Swaps the Personal API key for a 24-hour token. The reply is the token itself, as plain text. */
export async function garminToken(apiKey: string): Promise<string> {
  const res = await call(`${HOST}/personalapitoken-service/personal-api/personal-api-key/token`, {
    method: "POST", headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
  });
  return (await res.text()).trim().replace(/^"|"$/g, "");
}

type Raw = { steps: any[]; sleeps: any[]; hrv: any[]; summaries: any[] };
export function mapGarmin(raw: Raw): DayRow[] {
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day }).get(day)!;
  for (const s of raw.steps) if (s.totalSteps != null) row(s.calendarDate).steps = s.totalSteps;
  for (const s of raw.sleeps) if (s.sleepTimeSeconds) row(s.calendarDate).sleep_minutes = Math.round(s.sleepTimeSeconds / 60);
  for (const h of raw.hrv) if (h.lastNightAvg) row(h.calendarDate).hrv = h.lastNightAvg;
  for (const d of raw.summaries) if (d.heartRate?.restingValue) row(d.calendarDate).rhr = d.heartRate.restingValue;
  return [...rows.values()];
}

export const garminWorkouts = (list: any[]) => workoutMinutes(list.flatMap((a) => {
  const start = Date.parse(`${String(a.startTimeLocal ?? "").replace(" ", "T").slice(0, 19)}Z`), seconds = Number(a.duration);
  if (!Number.isFinite(start) || !(seconds > 0)) return [];
  return [{ kind: a.activityType?.typeKey ?? "", day: new Date(start).toISOString().slice(0, 10), start, end: start + seconds * 1000 }];
}));

export async function fetchGarmin(apiKey: string, from: string, today: string): Promise<DayRow[]> {
  const token = await garminToken(apiKey);
  const get = (path: string) => getJson(`${HOST}${path}`, token);
  const out: Raw = { steps: [], sleeps: [], hrv: [], summaries: [] };
  for (const [a, b] of chunks(from, today, 28)) { // steps accept 28 days at most
    const [steps, sleeps, hrv, summaries] = await Promise.all([
      get(`/usersummary-service/stats/steps/daily/${a}/${b}`),
      get(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`),
      get(`/hrv-service/hrv/daily/${a}/${b}`),
      get(`/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`),
    ]);
    out.steps.push(...(steps ?? []));
    out.sleeps.push(...(sleeps ?? []));
    out.hrv.push(...(hrv?.hrvSummaries ?? []));
    out.summaries.push(...(summaries?.data ?? []));
  }
  const activities = await optional("garmin workouts", (async () => {
    const found: any[] = [];
    for (let start = 0; start < 1000; start += 100) {
      const page = await get(`/activitylist-service/activities/search/activities?start=${start}&limit=100&startDate=${from}&endDate=${today}`);
      if (!Array.isArray(page)) throw new Error("activities came back in an unexpected shape");
      found.push(...page);
      if (page.length < 100) break;
    }
    return found;
  })());
  return withWorkouts(mapGarmin(out), activities && everyDay(garminWorkouts(activities), from, today));
}
