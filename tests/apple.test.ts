import assert from "node:assert/strict";
import { test } from "node:test";
import { amount, AppleInputError, explain, mapApple, nights, steps, tidyNames, wallClock } from "../lib/providers/apple.ts";

const t = (s: string) => wallClock(s)!;
test("dates: the phone's own clock time, whatever the format", () => {
  const want = Date.UTC(2026, 0, 20, 0, 18);
  for (const s of ["2026-01-20T00:18:00-04:00", "2026-01-20T00:18:00+01:00", "Jan 20, 2026 at 12:18 AM", "January 20, 2026, 12:18 a.m.", "20 Jan 2026 at 00:18"]) assert.equal(wallClock(s), want, s);
  assert.equal(wallClock("20/01/2026, 00:18"), null); // day and month could be either way round
  assert.equal(wallClock("Jan 20, 2026 at 1:05 PM"), Date.UTC(2026, 0, 20, 13, 5));
});
test("numbers", () => { assert.deepEqual(["1,234", "61,5", "61.5 ms", "12", "x"].map(amount), [1234, 61.5, 61.5, 12, null]); });
test("steps: a walk counted by both devices counts once", () => {
  const d = steps([
    { start: t("2026-12-21T09:00"), end: t("2026-12-21T09:10"), value: 1000, source: "Anna’s Apple Watch" },
    { start: t("2026-12-21T09:00"), end: t("2026-12-21T09:20"), value: 1800, source: "Anna’s iPhone" }, // half overlaps
    { start: t("2026-12-21T18:00"), end: t("2026-12-21T18:05"), value: 400, source: "Anna’s iPhone" }, // watch on the charger
  ]);
  assert.equal(d.get("2026-12-21"), 2300);
});
test("steps: with only a phone, everything counts", () => {
  assert.equal(steps([1, 2].map((h) => ({ start: t(`2026-12-21T0${h}:00`), end: t(`2026-12-21T0${h}:10`), value: 500, source: "iPhone" }))).get("2026-12-21"), 1000);
});
test("sleep: overlaps count once, awake and in-bed time and naps don't count", () => {
  const r = (a: string, b: string, stage: string) => ({ start: t(a), end: t(b), stage });
  const n = nights([
    r("2026-12-20T22:30", "2026-12-21T07:00", "In Bed"), r("2026-12-20T23:00", "2026-12-21T02:00", "Core"),
    r("2026-12-21T02:00", "2026-12-21T02:20", "Awake"), r("2026-12-21T02:20", "2026-12-21T06:20", "REM"),
    r("2026-12-20T23:30", "2026-12-21T06:00", "Asleep"), r("2026-12-21T14:00", "2026-12-21T15:00", "Core"),
  ]);
  assert.deepEqual([...n], [["2026-12-21", 440]]);
});
const body = {
  steps_start: "2026-12-21T09:00:00-04:00\n2026-12-22T09:00:00-04:00", steps_end: "2026-12-21T09:10:00-04:00\n2026-12-22T09:10:00-04:00", steps_value: "900\n1,100", steps_source: "iPhone\niPhone",
  hrv_start: ["2026-12-21T03:00:00-04:00", "2026-12-21T13:00:00-04:00"], hrv_value: [40, 50],
};
test("a whole upload, with old and future days dropped", () => {
  assert.deepEqual(mapApple(body, "2026-12-01", "2026-12-31"), [{ day: "2026-12-21", steps: 900, hrv: 45 }, { day: "2026-12-22", steps: 1100 }]);
  assert.deepEqual(mapApple(body, "2026-12-22", "2026-12-31"), [{ day: "2026-12-22", steps: 1100 }]);
});
test("mistakes in the shortcut say what to fix", () => {
  assert.throws(() => mapApple({ ...body, steps_source: "iPhone" }, "2026-12-01", "2026-12-31"), (e) => e instanceof AppleInputError && /steps_source has 1/.test(e.message));
  assert.throws(() => mapApple({ hrv_start: "21/12/2026", hrv_value: "4" }, "2026-12-01", "2026-12-31"), /ISO 8601/);
});
test("field names survive capitals, spaces and dashes", () => {
  assert.deepEqual(mapApple(tidyNames({ "Rhr Start ": "2026-12-21T03:00:00-04:00", "RHR-value": "58" }), "2026-12-01", "2026-12-31"), [{ day: "2026-12-21", rhr: 58 }]);
});
test("when nothing is usable, it says what arrived", () => {
  assert.match(explain({}, "2026-12-01"), /no fields/);
  assert.match(explain({ resting: "58" }, "2026-12-01"), /resting: not a name I know[^]*look like steps_start/);
  assert.match(explain({ rhr_start: "", rhr_value: "" }, "2026-12-01"), /rhr_start: empty[^]*own Find action/);
  assert.match(explain({ rhr_start: "2025-01-01T00:00", rhr_value: "58" }, "2026-12-01"), /1 sent, first is "2025-01-01T00:00"[^]*2026-12-01 or later/);
  assert.match(explain({ rhr_start: { a: 1 } }, "2026-12-01"), /choose Text/);
});
test("dates the way a Canadian iPhone writes them", () => {
  assert.equal(wallClock("2026-11-25, 7:39 AM"), Date.UTC(2026, 10, 25, 7, 39));
  assert.equal(wallClock("2026-11-25, 7:39 p.m."), Date.UTC(2026, 10, 25, 19, 39));
  assert.equal(wallClock("2026-11-25 at 12:05\u202fa.m."), Date.UTC(2026, 10, 25, 0, 5));
  assert.equal(wallClock("2026-11-25, 19:39"), Date.UTC(2026, 10, 25, 19, 39));
});
test("steps and sleep need a time, resting heart rate doesn't", () => {
  assert.throws(() => mapApple({ sleep_start: "2026-12-21", sleep_end: "2026-12-21", sleep_value: "Core" }, "2026-12-01", "2026-12-31"), /no time in them/);
  assert.equal(mapApple({ rhr_start: "2026-12-21", rhr_value: "58 count/min" }, "2026-12-01", "2026-12-31")[0]!.rhr, 58);
});
const app = (...metrics: object[]) => mapApple({ data: { metrics } }, "2026-12-01", "2026-12-31");
test("health auto export: daily totals and a night's sleep", () => {
  assert.deepEqual(app(
    { name: "step_count", units: "count", data: [{ date: "2026-12-21 00:00:00 -0400", qty: 8500.4, source: "" }] },
    { name: "heart_rate_variability", units: "ms", data: [{ date: "2026-12-21 00:00:00 -0400", qty: 57.878 }] },
    { name: "resting_heart_rate", units: "count/min", data: [{ date: "2026-12-21 00:00:00 -0400", qty: 58 }] },
    { name: "heart_rate", units: "count/min", data: [{ date: "2026-12-21 00:00:00 -0400", Avg: 70, Min: 50, Max: 150 }] },
    { name: "sleep_analysis", units: "hr", data: [{ date: "2026-12-20 00:00:00 -0400", totalSleep: 7.5, asleep: 0.5, core: 3.5, deep: 1.5, rem: 2, sleepStart: "2026-12-20 23:00:00 -0400", sleepEnd: "2026-12-21 06:30:00 -0400" }] },
  ), [{ day: "2026-12-21", steps: 8500, sleep_minutes: 450, hrv: 57.9, rhr: 58 }]);
});
test("health auto export: hourly steps add up, and sleep stages are pieced together", () => {
  const seg = (a: string, b: string, value: string) => ({ startDate: `2026-12-21 ${a}:00 -0400`, endDate: `2026-12-21 ${b}:00 -0400`, qty: 1, value });
  assert.deepEqual(app(
    { name: "step_count", units: "count", data: [{ date: "2026-12-21 09:00:00 -0400", qty: 1000 }, { date: "2026-12-21 10:00:00 -0400", qty: 500 }] },
    { name: "sleep_analysis", units: "hr", data: [seg("00:00", "03:00", "Core"), seg("03:00", "03:30", "Awake"), seg("03:30", "06:00", "REM")] },
  ), [{ day: "2026-12-21", steps: 1500, sleep_minutes: 330 }]);
});
test("marrow: plain days", () => {
  assert.deepEqual(app({ name: "step_count", units: "count", data: [{ date: "2026-12-21", qty: 8746 }] }, { name: "sleep_analysis", units: "h", data: [{ date: "2026-12-21", totalSleep: 7.2, asleep: 7.2, deep: 1.1 }] }),
    [{ day: "2026-12-21", steps: 8746, sleep_minutes: 432 }]);
});
test("odd app data is skipped, not crashed on", () => {
  assert.deepEqual(app({ name: "step_count", data: [null, { qty: 5 }, { date: "x", qty: 5 }, { date: "2026-12-21", qty: "many" }] }, { name: "sleep_analysis" }), []);
});
test("health auto export: workouts, without the walk", () => {
  const w = (name: string, from: string, to: string, duration: number) => ({ id: name, name, start: `2026-12-21 ${from}:00 -0400`, end: `2026-12-21 ${to}:00 -0400`, duration });
  assert.deepEqual(mapApple({ data: { workouts: [w("Traditional Strength Training", "18:00", "18:50", 2700), w("Outdoor Walk", "08:00", "09:00", 3600), {}, null] } }, "2026-12-01", "2026-12-31"),
    [{ day: "2026-12-21", workout_minutes: 45, long_workouts: 0 }]);
});
test("health auto export: a workout left running", () => {
  assert.deepEqual(mapApple({ data: { workouts: [{ name: "Yoga", start: "2026-12-21 08:00:00 -0400", end: "2026-12-21 20:15:00 -0400", duration: 44100 }] } }, "2026-12-01", "2026-12-31"),
    [{ day: "2026-12-21", workout_minutes: 0, long_workouts: 1 }]);
});
