import assert from "node:assert/strict";
import { test } from "node:test";
import { decrypt, encrypt, seal, unseal } from "../lib/crypto.ts";
import { addDays, chunks, todayIn } from "../lib/dates.ts";
import { mapGarmin } from "../lib/providers/garmin.ts";
import { mapOura } from "../lib/providers/oura.ts";
import { mapWhoop } from "../lib/providers/whoop.ts";
import { board, overall, type Person } from "../lib/score.ts";

process.env.APP_SECRET = "a".repeat(40);
process.env.TOKEN_ENCRYPTION_KEY = "k".repeat(40);

test("whoop: overnight cycles land on the day you wake, in local time", () => {
  const rows = mapWhoop({
    cycles: [{ id: 1, start: "2026-12-21T03:10:00Z", timezone_offset: "-04:00", step_count: 9000 },   // 23:10 bedtime
      { id: 2, start: "2026-12-22T11:00:00Z", timezone_offset: "-04:00", step_count: 7000 }],          // 07:00 wake-up
    sleeps: [{ id: "s1", end: "2026-12-21T11:00:00Z", timezone_offset: "-04:00", nap: false, score_state: "SCORED",
      score: { stage_summary: { total_light_sleep_time_milli: 14_400_000, total_slow_wave_sleep_time_milli: 5_400_000, total_rem_sleep_time_milli: 5_400_000, total_awake_time_milli: 999_999 } } },
    { id: "nap", end: "2026-12-21T19:00:00Z", timezone_offset: "-04:00", nap: true, score_state: "SCORED", score: { stage_summary: { total_light_sleep_time_milli: 99_000_000 } } }],
    recoveries: [{ cycle_id: 1, sleep_id: "s1", score_state: "SCORED", score: { hrv_rmssd_milli: 61.5, resting_heart_rate: 52 } }],
    body: { weight_kilogram: 80 },
  }, "2026-12-22");
  assert.deepEqual(rows.find((r) => r.day === "2026-12-21"), { day: "2026-12-21", steps: 9000, sleep_minutes: 420, hrv: 61.5, rhr: 52 });
  assert.deepEqual(rows.find((r) => r.day === "2026-12-22"), { day: "2026-12-22", steps: 7000, weight_kg: 80 });
});
test("oura: naps are skipped and the main sleep wins", () => {
  const [r] = mapOura({ activity: [{ day: "2026-12-21", steps: 8000 }], info: null, sleeps: [
    { day: "2026-12-21", type: "late_nap", total_sleep_duration: 90_000 },
    { day: "2026-12-21", type: "long_sleep", total_sleep_duration: 27_000, average_hrv: 44, lowest_heart_rate: 55 }] }, "2026-12-22");
  assert.deepEqual(r, { day: "2026-12-21", steps: 8000, sleep_minutes: 450, hrv: 44, rhr: 55 });
});
test("garmin: weights arrive in grams", () => {
  const [r] = mapGarmin({ steps: [{ calendarDate: "2026-12-21", totalSteps: 10_000 }], sleeps: [{ calendarDate: "2026-12-21", sleepTimeSeconds: 25_200 }],
    hrv: [{ calendarDate: "2026-12-21", lastNightAvg: 35 }], summaries: [{ calendarDate: "2026-12-21", heartRate: { restingValue: 60 } }],
    weights: [{ summaryDate: "2026-12-21", latestWeight: { weight: 68_200 } }] });
  assert.deepEqual(r, { day: "2026-12-21", steps: 10_000, sleep_minutes: 420, hrv: 35, rhr: 60, weight_kg: 68.2 });
});
test("dates", () => {
  assert.deepEqual(chunks("2026-11-15", "2026-12-25", 28), [["2026-11-15", "2026-12-12"], ["2026-12-13", "2026-12-25"]]);
  assert.equal(todayIn("America/Halifax", new Date("2026-12-26T03:00:00Z")), "2026-12-25");
});
test("secrets: bound to the member, and cookies can't be forged or repurposed", () => {
  const e = encrypt({ apiKey: "x" }, "m1");
  assert.deepEqual(decrypt(e, "m1"), { apiKey: "x" });
  assert.throws(() => decrypt(e, "m2"));
  const c = seal("member", { id: 1 }, 60);
  assert.deepEqual(unseal("member", c), { id: 1 });
  assert.equal(unseal("admin", c), null);
  assert.equal(unseal("member", `${c}x`), null);
  assert.equal(unseal("member", seal("member", 1, -1)), null);
});

const T = "2026-12-25";
const person = (id: string, hrvUsual: number, hrvWeek: number, over: Partial<Person> = {}): Person => ({
  id, name: id, provider: "oura", today: T, share: { steps: true, sleep: true, hrv: true, rhr: true, weight: false },
  days: Array.from({ length: 38 }, (_, ago) => ({ day: addDays(T, -ago), hrv: ago <= 7 ? hrvWeek : hrvUsual, rhr: ago <= 7 ? hrvWeek : hrvUsual, steps: ago === 0 ? 999_999 : 5000 })), ...over });
test("hrv ranks against yourself, not on the raw number", () => {
  const b = board([person("high", 100, 100), person("low", 30, 33)], "hrv");
  assert.deepEqual(b.entries.map((e) => [e.id, e.rank, Math.round(e.score)]), [["low", 1, 10], ["high", 2, 0]]);
});
test("a lower resting heart rate wins", () => {
  assert.equal(board([person("up", 50, 55), person("down", 50, 48)], "rhr").entries[0]!.id, "down");
});
test("today is left out, and ties share rank and points", () => {
  const b = board([person("a", 1, 1), person("b", 1, 1)], "steps");
  assert.deepEqual(b.entries.map((e) => [e.raw, e.rank, e.points]), [[5000, 1, 3], [5000, 1, 3]]);
});
test("unshared stats never appear, and new people wait for a baseline", () => {
  const hidden = person("h", 50, 50, { share: { steps: true, sleep: true, hrv: false, rhr: true, weight: false } });
  const fresh = person("n", 50, 50); fresh.days = fresh.days.slice(0, 9);
  const b = board([hidden, fresh], "hrv");
  assert.equal(b.entries.length, 0);
  assert.deepEqual(b.waiting.map((w) => w.reason), ["Still learning their usual"]);
  assert.equal(overall([hidden, fresh], [b])[0]!.points, 0);
});
