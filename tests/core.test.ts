import assert from "node:assert/strict";
import { test } from "node:test";
import { decrypt, encrypt, seal, unseal } from "../lib/crypto.ts";
import { addDays, chunks, todayIn } from "../lib/dates.ts";
import { mapGarmin } from "../lib/providers/garmin.ts";
import { mapOura } from "../lib/providers/oura.ts";
import { mapWhoop } from "../lib/providers/whoop.ts";
import { mondayOf, race, vital, weekly, type Person } from "../lib/score.ts";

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
  });
  assert.deepEqual(rows.find((r) => r.day === "2026-12-21"), { day: "2026-12-21", steps: 9000, sleep_minutes: 420, hrv: 61.5, rhr: 52 });
  assert.deepEqual(rows.find((r) => r.day === "2026-12-22"), { day: "2026-12-22", steps: 7000 });
});
test("oura: naps are skipped and the main sleep wins", () => {
  const [r] = mapOura({ activity: [{ day: "2026-12-21", steps: 8000 }], sleeps: [
    { day: "2026-12-21", type: "late_nap", total_sleep_duration: 90_000 },
    { day: "2026-12-21", type: "long_sleep", total_sleep_duration: 27_000, average_hrv: 44, lowest_heart_rate: 55 }] });
  assert.deepEqual(r, { day: "2026-12-21", steps: 8000, sleep_minutes: 450, hrv: 44, rhr: 55 });
});
test("garmin: each stat comes from its own list", () => {
  const [r] = mapGarmin({ steps: [{ calendarDate: "2026-12-21", totalSteps: 10_000 }], sleeps: [{ calendarDate: "2026-12-21", sleepTimeSeconds: 25_200 }],
    hrv: [{ calendarDate: "2026-12-21", lastNightAvg: 35 }], summaries: [{ calendarDate: "2026-12-21", heartRate: { restingValue: 60 } }] });
  assert.deepEqual(r, { day: "2026-12-21", steps: 10_000, sleep_minutes: 420, hrv: 35, rhr: 60 });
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

// Friday 25 December 2026. The week runs from Monday 21.
const T = "2026-12-25";
const share = { steps: true, sleep: true, hrv: true, rhr: true };
const person = (id: string, steps: Record<string, number>, over: Partial<Person> = {}): Person => ({
  id, name: id, provider: "oura", today: T, share, days: Object.entries(steps).map(([d, n]) => ({ day: `2026-12-${d}`, steps: n })), ...over });
const week = (...n: number[]) => Object.fromEntries(n.map((v, i) => [21 + i, v]));

test("the week starts on Monday, even on a Sunday", () => {
  assert.deepEqual(["2026-12-21", "2026-12-25", "2026-12-27", "2026-12-28"].map(mondayOf), ["2026-12-21", "2026-12-21", "2026-12-21", "2026-12-28"]);
});
test("each finished day gives a point, today never does, and ties both score", () => {
  const w = weekly([person("a", week(9000, 5000, 7000, 8000, 99_999)), person("b", week(8000, 6000, 7000, 1000, 0))]);
  assert.deepEqual(w.finished.length, 4);
  assert.deepEqual(w.overall.map((r) => [r.id, r.points, r.rank]), [["a", 3, 1], ["b", 2, 2]]);
  assert.equal(w.steps.rows[0]!.average, 7250);
  assert.equal(w.steps.rows[0]!.soFar, 99_999);
  assert.equal(w.stepLines[0]!.values[4], 99_999);
  assert.equal(w.stepLines[0]!.values[5], null);
});
test("a day isn't over until it has ended for everyone", () => {
  const ahead = person("a", week(1, 1, 1, 1, 9), { today: "2026-12-26" });
  assert.equal(weekly([ahead, person("b", week(0, 0, 0, 0, 5))]).steps.winners["2026-12-25"], undefined);
});
test("no point without someone to beat", () => {
  assert.equal(weekly([person("a", week(9000)), person("b", {})]).overall[0]!.points, 0);
});
test("one lucky day can't top the average, but still wins its point", () => {
  const r = race([person("new", { 24: 30_000 }), person("b", week(8000, 8000, 8000, 8000))], "steps", ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]);
  assert.deepEqual(r.rows.map((x) => [x.id, x.rank, x.wins]), [["b", 1, 0], ["new", null, 1]]);
});
test("last week's winner is worked out separately", () => {
  const w = weekly([person("a", { 14: 9000, 15: 9000, 21: 1 }), person("b", { 14: 1, 15: 1, 21: 9000 })]);
  assert.deepEqual(w.lastWeek, { names: ["a"], points: 2 });
  assert.equal(w.overall[0]!.id, "b");
});
test("unshared steps don't score and never reach the chart", () => {
  const w = weekly([person("a", week(9000), { share: { ...share, steps: false } }), person("b", week(1)), person("c", week(2))]);
  assert.deepEqual(w.stepLines.map((l) => l.id), ["b", "c"]);
  assert.equal(w.overall[0]!.id, "c");
});
test("hrv is compared with your own usual, once there is one", () => {
  const p = person("a", {}, { days: Array.from({ length: 20 }, (_, i) => ({ day: addDays(T, -i), hrv: i === 0 ? 55 : 50 })) });
  assert.deepEqual(vital(p, "hrv"), { value: 55, night: "last", change: 10 });
  assert.equal(vital({ ...p, days: p.days.slice(0, 5) }, "hrv")!.change, null);
  assert.equal(vital({ ...p, days: p.days.slice(1) }, "hrv")!.night, "previous");
  assert.equal(vital(p, "rhr"), null);
});
