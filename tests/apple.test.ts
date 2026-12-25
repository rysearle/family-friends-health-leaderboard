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
