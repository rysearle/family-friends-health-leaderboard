import assert from "node:assert/strict";
import { test } from "node:test";
import { decrypt, encrypt, seal, unseal } from "../lib/crypto.ts";
import { addDays, chunks, todayIn } from "../lib/dates.ts";
import { garminWorkouts, mapGarmin } from "../lib/providers/garmin.ts";
import { mapOura, ouraWorkouts } from "../lib/providers/oura.ts";
import { mapWhoop, whoopWorkouts } from "../lib/providers/whoop.ts";
import { isExercise, tooLong, withWorkouts, workoutMinutes } from "../lib/providers/workouts.ts";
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
const share = { steps: true, workouts: true, sleep: true, hrv: true, rhr: true };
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
  assert.equal(w.steps.rows[0]!.score, 7250);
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
  assert.deepEqual(w.lastWeek, { from: "2026-12-14", names: ["a"], points: 2 });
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

const out = (m: Map<string, number>) => Object.fromEntries(m);
test("workouts: each device's format, in local time", () => {
  assert.deepEqual(out(workoutMinutes(whoopWorkouts([{ sport_name: "weightlifting", start: "2026-12-22T01:00:00Z", end: "2026-12-22T01:45:00Z", timezone_offset: "-04:00", score_state: "PENDING_SCORE" }]))), { "2026-12-21": 45 });
  assert.deepEqual(out(workoutMinutes(ouraWorkouts([{ activity: "strength_training", day: "2026-12-21", start_datetime: "2026-12-21T18:00:00-04:00", end_datetime: "2026-12-21T18:30:00-04:00" }, { activity: "houseWork", day: "2026-12-21", start_datetime: "2026-12-21T10:00:00-04:00", end_datetime: "2026-12-21T11:00:00-04:00" }]))), { "2026-12-21": 30 });
  assert.deepEqual(out(workoutMinutes(garminWorkouts([{ activityType: { typeKey: "strength_training" }, startTimeLocal: "2026-12-21 23:30:00", duration: 2700.4 }, { activityType: { typeKey: "casual_walking" }, startTimeLocal: "2026-12-21 08:00:00", duration: 3600 }, {}]))), { "2026-12-21": 45 });
});
test("workouts: walks and rest don't count, but hikes and wheelchair workouts do", () => {
  for (const k of ["walking", "Outdoor Walk", "dog walking", "speed_walking", "Sauna", "ice-bath", "houseWork", "Meditation"]) assert.equal(isExercise(k), false, k);
  for (const k of ["Weightlifting", "strength_training", "Traditional Strength Training", "Hiking", "Outdoor Wheelchair Walk Pace", "snowboarding", ""]) assert.equal(isExercise(k), true, k);
});
test("workouts: overlaps count once, pauses don't count, sessions add up", () => {
  const w = (from: number, to: number, seconds?: number) => ({ kind: "Yoga", day: "2026-12-21", start: from * 60_000, end: to * 60_000, seconds });
  assert.equal(workoutMinutes([w(0, 45), w(2, 50)]).get("2026-12-21"), 50);
  assert.equal(workoutMinutes([w(0, 60, 2400), w(100, 120)]).get("2026-12-21"), 60);
  assert.equal(workoutMinutes([w(0, 60), w(10, 20), w(30, 40)]).get("2026-12-21"), 60);
  assert.equal(workoutMinutes([w(10, 5)]).size, 0);
});
test("workouts: rest days are zeros, and rows are kept if workouts aren't allowed", () => {
  const rows = [{ day: "2026-12-21", steps: 5 }];
  const yoga = [{ kind: "Yoga", day: "2026-12-22", start: 0, end: 30 * 60_000 }];
  assert.deepEqual(withWorkouts(rows, yoga, "2026-12-21", "2026-12-22"), [{ day: "2026-12-21", steps: 5, workout_minutes: 0, long_workouts: 0 }, { day: "2026-12-22", workout_minutes: 30, long_workouts: 0 }]);
  assert.equal(withWorkouts(rows, null, "2026-12-21", "2026-12-22"), rows);
});
const trains = (id: string, m: Record<string, number | null>, over: Partial<Person> = {}) => person(id, {}, { days: Object.entries(m).map(([d, n]) => ({ day: `2026-12-${d}`, workout_minutes: n })), ...over });
test("workouts: a point for the most, none on a shared rest day, and today only adds to the total", () => {
  const w = weekly([trains("a", { 21: 45, 22: 0, 25: 60 }), trains("b", { 21: 30, 23: 20 }), person("c", week(1))]);
  assert.deepEqual(w.workouts.winners, { "2026-12-21": ["a"], "2026-12-23": ["b"] });
  assert.deepEqual(w.workouts.rows.map((r) => [r.id, r.rank, r.score, r.wins]), [["a", 1, 105, 1], ["b", 2, 50, 1], ["c", null, null, 0]]);
});
test("workouts: training alone wins nothing if nobody else sends them", () => {
  assert.equal(weekly([trains("a", { 21: 45 }), person("b", week(1))]).overall.find((r) => r.id === "a")!.points, 0);
});
test("workouts: weeks before they were added keep their result", () => {
  assert.equal(weekly([trains("a", { 14: 45 }), trains("b", { 14: 30 })]).lastWeek, null);
});
test("apple hrv is a week's average against the month before, and leaves today out", () => {
  const days = Array.from({ length: 40 }, (_, i) => ({ day: addDays(T, -i), hrv: i === 0 ? 170 : i <= 7 ? 90 : 100 }));
  assert.deepEqual(vital(person("a", {}, { provider: "apple", days }), "hrv"), { value: 90, night: "week", change: -10 });
  assert.equal(vital(person("a", {}, { provider: "apple", days: days.slice(0, 3) }), "hrv"), null);
});

test("workouts: a session over 6 hours is left out and flagged, and the rest of the day still counts", () => {
  const w = (from: number, to: number, over: object = {}) => ({ kind: "Hiking", day: "2026-12-21", start: from * 60_000, end: to * 60_000, ...over });
  const list = [w(0, 735), w(800, 845)];
  assert.deepEqual([workoutMinutes(list).get("2026-12-21"), tooLong(list).get("2026-12-21")], [45, 1]);
  assert.deepEqual([workoutMinutes([w(0, 360)]).get("2026-12-21"), tooLong([w(0, 360)]).size], [360, 0]);
  assert.equal(tooLong([w(0, 480, { seconds: 5 * 3600 })]).size, 0); // long pauses don't count against it
  assert.equal(tooLong([w(0, 3000)]).get("2026-12-21"), 1); // more than a day
  assert.equal(tooLong([w(0, 735, { kind: "casual_walking" })]).size, 0);
  assert.deepEqual(withWorkouts([], [w(0, 735)], "2026-12-21", "2026-12-21"), [{ day: "2026-12-21", workout_minutes: 0, long_workouts: 1 }]);
});
test("workouts: a skipped session wins nothing, and only this week's are mentioned", () => {
  const a = person("a", {}, { days: [{ day: "2026-12-21", workout_minutes: 0, long_workouts: 1 }, { day: "2026-12-14", workout_minutes: 0, long_workouts: 1 }] });
  const r = weekly([a, trains("b", { 21: 20 })]).workouts;
  assert.deepEqual(r.winners, { "2026-12-21": ["b"] });
  assert.deepEqual(r.rows.map((x) => [x.id, x.tooLong]), [["b", 0], ["a", 1]]);
});
