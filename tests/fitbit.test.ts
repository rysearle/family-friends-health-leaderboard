import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchFitbit, fitbitOAuth, fitbitWorkouts, mapFitbit } from "../lib/providers/fitbit.ts";
import { ReconnectError } from "../lib/providers/http.ts";
import { authorizeUrl, exchangeCode, PartialError, refreshTokens } from "../lib/providers/oauth.ts";
import { signInService } from "../lib/providers/signin.ts";
import { workoutMinutes } from "../lib/providers/workouts.ts";

process.env.APP_URL = "https://example.test";
process.env.FITBIT_CLIENT_ID = "id";
process.env.FITBIT_CLIENT_SECRET = "secret";
const date = (day: number) => ({ year: 2026, month: 12, day });
const session = (startTime: string, endTime: string, offset = "-14400s") => ({ startTime, endTime, startUtcOffset: offset, endUtcOffset: offset });
const night = (end: string, mins: string, metadata = {}) => ({ sleep: { interval: session("2026-12-21T03:00:00Z", end), summary: { minutesAsleep: mins }, metadata } });

/** Answers every request with `reply` and remembers what was asked. */
async function faking<T>(reply: (url: URL, init: RequestInit) => unknown, run: () => Promise<T>) {
  const real = globalThis.fetch, asked: { url: URL; init: RequestInit }[] = [];
  globalThis.fetch = (async (u: any, init: RequestInit = {}) => {
    const url = new URL(u); asked.push({ url, init });
    const r = reply(url, init);
    return r instanceof Response ? r : Response.json(r);
  }) as typeof fetch;
  try { return { asked, result: await run() }; } finally { globalThis.fetch = real; }
}

test("fitbit: numbers sent as text become one row a day, and naps are skipped", () => {
  assert.deepEqual(mapFitbit({
    steps: [{ civilStartTime: { date: date(21) }, steps: { countSum: "8123" } }, { civilStartTime: { date: date(22) } }],
    sleeps: [night("2026-12-21T11:00:00Z", "431"), night("2026-12-21T19:00:00Z", "600", { nap: true }), night("2026-12-21T12:00:00Z", "20")],
    rhr: [{ dailyRestingHeartRate: { date: date(21), beatsPerMinute: "61" } }],
    hrv: [{ dailyHeartRateVariability: { date: date(21), averageHeartRateVariabilityMilliseconds: 32.5 } }],
  }), [{ day: "2026-12-21", steps: 8123, sleep_minutes: 431, rhr: 61, hrv: 32.5 }]);
});
test("fitbit: sleep and workouts use the person's own date, not UTC", () => {
  const [r] = mapFitbit({ steps: [], sleeps: [night("2026-12-22T02:00:00Z", "300")], rhr: [], hrv: [] });
  assert.equal(r!.day, "2026-12-21");
  const [w] = fitbitWorkouts([{ exercise: { exerciseType: "YOGA", interval: session("2026-12-22T01:00:00Z", "2026-12-22T01:45:00Z"), activeDuration: "2400s" } }]);
  assert.equal(w!.day, "2026-12-21");
  assert.equal(w!.seconds, 2400);
});
test("fitbit: walks, errands and rest don't count as workouts", () => {
  const list = (types: string[]) => fitbitWorkouts(types.map((exerciseType, i) => ({ exercise: { exerciseType,
    interval: session(`2026-12-21T${10 + i}:00:00Z`, `2026-12-21T${10 + i}:30:00Z`) } })));
  assert.equal(workoutMinutes(list(["WALKING", "DOG_WALKING", "TREADMILL_WALK", "SAUNA", "STEAM_ROOM", "LAUNDRY", "SHOWERING", "DRIVING", "MEDITATE", "COOKING"])).size, 0);
  assert.deepEqual([...workoutMinutes(list(["SWIMMING_POOL", "WATER_AEROBICS", "WHEELCHAIR", "TAI_CHI"]))], [["2026-12-21", 120]]);
});
test("fitbit: asks for the right dates, reads every page and fills in rest days", async () => {
  const { asked, result } = await faking((url) => {
    if (url.pathname.endsWith("steps/dataPoints:dailyRollUp")) return { rollupDataPoints: [{ civilStartTime: { date: date(21) }, steps: { countSum: "5000" } }] };
    if (url.pathname.includes("/sleep/")) return url.searchParams.get("pageToken") ? { dataPoints: [night("2026-12-21T11:00:00Z", "400")] } : { dataPoints: [night("2026-12-19T11:00:00Z", "390")], nextPageToken: "p2" };
    return {};
  }, () => fetchFitbit("tok", "2026-12-20", "2026-12-21"));
  assert.deepEqual(result.sort((a, b) => a.day.localeCompare(b.day)), [
    { day: "2026-12-20", workout_minutes: 0, long_workouts: 0 },
    { day: "2026-12-21", steps: 5000, sleep_minutes: 400, workout_minutes: 0, long_workouts: 0 }]);
  assert.deepEqual(JSON.parse(String(asked[0]!.init.body)), { range: { start: { date: date(20) }, end: { date: date(22) } } });
  const filter = (type: string) => asked.find((a) => a.url.pathname.includes(`/${type}/`))!.url.searchParams.get("filter");
  assert.equal(filter("sleep"), 'sleep.interval.end_time >= "2026-12-19T00:00:00Z" AND sleep.interval.end_time < "2026-12-23T00:00:00Z"');
  assert.equal(filter("daily-resting-heart-rate"), 'daily_resting_heart_rate.date >= "2026-12-20" AND daily_resting_heart_rate.date < "2026-12-22"');
});
test("fitbit: signing in asks for lasting access and every permission", async () => {
  const q = new URL(authorizeUrl(fitbitOAuth, "s")).searchParams;
  assert.equal(q.get("access_type"), "offline");
  assert.equal(q.get("prompt"), "consent");
  assert.equal(q.get("redirect_uri"), "https://example.test/api/oauth/fitbit");
  const token = (scope: string) => () => ({ access_token: "a", refresh_token: "r", expires_in: 3600, scope });
  const ok = await faking(token(fitbitOAuth.scope.split(" ").reverse().join(" ")), () => exchangeCode(fitbitOAuth, "c"));
  assert.equal(ok.result.refresh, "r");
  await assert.rejects(faking(token(fitbitOAuth.scope.split(" ")[0]!), () => exchangeCode(fitbitOAuth, "c")), PartialError);
});
test("fitbit: a refresh keeps the old refresh token, and a refused one asks to reconnect", async () => {
  const old = { access: "a", refresh: "keep", expiresAt: 0 };
  const { result } = await faking(() => ({ access_token: "b", expires_in: 3600, scope: fitbitOAuth.scope }), () => refreshTokens(fitbitOAuth, old));
  assert.equal(result.refresh, "keep");
  await assert.rejects(faking(() => Response.json({ error: "invalid_grant" }, { status: 400 }), () => refreshTokens(fitbitOAuth, old)), ReconnectError);
});
test("only known services can be signed in to", () => {
  assert.equal(signInService("fitbit")!.config.name, "fitbit");
  for (const n of ["garmin", "apple", "constructor", ""]) assert.equal(signInService(n), null);
});
