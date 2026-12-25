import { chunks } from "../dates.ts";
import type { DayRow } from "../types.ts";
import { call, getJson, ProviderError } from "./http.ts";

const HOST = process.env.GARMIN_API_HOST ?? "https://personal.connectapi.garmin.com";

/** Swaps the Personal API key for a 24-hour token. The reply is the token itself, as plain text. */
export async function garminToken(apiKey: string): Promise<string> {
  const request = () => call(`${HOST}/personalapitoken-service/personal-api/personal-api-key/token`, {
    method: "POST", headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
  });
  const res = await request().catch((e) => {
    // One more go if Garmin was silent or broke. A clear refusal won't change.
    if (e instanceof ProviderError && (!e.status || e.status >= 500)) return request();
    throw e;
  });
  return (await res.text()).trim().replace(/^"|"$/g, "");
}

type Raw = { steps: any[]; sleeps: any[]; hrv: any[]; summaries: any[]; weights: any[] };
export function mapGarmin(raw: Raw): DayRow[] {
  const rows = new Map<string, DayRow>();
  const row = (day: string) => rows.get(day) ?? rows.set(day, { day }).get(day)!;
  for (const s of raw.steps) if (s.totalSteps != null) row(s.calendarDate).steps = s.totalSteps;
  for (const s of raw.sleeps) if (s.sleepTimeSeconds) row(s.calendarDate).sleep_minutes = Math.round(s.sleepTimeSeconds / 60);
  for (const h of raw.hrv) if (h.lastNightAvg) row(h.calendarDate).hrv = h.lastNightAvg;
  for (const d of raw.summaries) if (d.heartRate?.restingValue) row(d.calendarDate).rhr = d.heartRate.restingValue;
  for (const w of raw.weights) if (w.latestWeight?.weight) row(w.summaryDate).weight_kg = w.latestWeight.weight / 1000; // grams
  return [...rows.values()];
}

export async function fetchGarmin(apiKey: string, from: string, today: string): Promise<DayRow[]> {
  const token = await garminToken(apiKey);
  const get = (path: string) => getJson(`${HOST}${path}`, token);
  const out: Raw = { steps: [], sleeps: [], hrv: [], summaries: [], weights: [] };
  for (const [a, b] of chunks(from, today, 28)) { // steps accept 28 days at most
    const [steps, sleeps, hrv, summaries, weights] = await Promise.all([
      get(`/usersummary-service/stats/steps/daily/${a}/${b}`),
      get(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`),
      get(`/hrv-service/hrv/daily/${a}/${b}`),
      get(`/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`),
      get(`/weight-service/weight/range/${a}/${b}?includeAll=true`),
    ]);
    out.steps.push(...(steps ?? []));
    out.sleeps.push(...(sleeps ?? []));
    out.hrv.push(...(hrv?.hrvSummaries ?? []));
    out.summaries.push(...(summaries?.data ?? []));
    out.weights.push(...(weights?.dailyWeightSummaries ?? []));
  }
  return mapGarmin(out);
}
