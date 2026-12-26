import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "../lib/dates.ts";
import { GONE, history, pastWeeks, toSave, weekly, type Person } from "../lib/score.ts";

const MON = "2027-01-04", share = { steps: true, workouts: true, sleep: true, hrv: true, rhr: true };
const person = (id: string, steps: number, today = "2027-01-13", over: Partial<Person> = {}): Person => ({
  id, name: id, provider: "oura", today, share, days: Array.from({ length: 7 }, (_, i) => ({ day: addDays(MON, i), steps })), ...over });
const at = (today: string) => [person("a", 9000, today), person("b", 8000, today)];
const saved = toSave(at("2027-01-13"), []);

test("weeks: saved two days after they end, and only once", () => {
  assert.equal(toSave(at("2027-01-12"), []).some((w) => w.monday === MON), false);
  assert.deepEqual(saved.find((w) => w.monday === MON)!.winners.steps, Object.fromEntries(Array.from({ length: 7 }, (_, i) => [addDays(MON, i), ["a"]])));
  assert.deepEqual(toSave(at("2027-01-13"), saved), []);
  assert.deepEqual(toSave([], []), []);
});
test("weeks: a day behind anywhere holds it back for everyone", () => {
  assert.equal(toSave([person("a", 1), person("b", 2, "2027-01-12")], []).some((w) => w.monday === MON), false);
});
test("weeks: no health numbers are saved", () => assert.equal(/9000|8000/.test(JSON.stringify(saved)), false));
test("weeks: late numbers, a new person and turning sharing off can't change a saved week", () => {
  const off = { ...share, steps: false, workouts: false };
  const now = [person("a", 10, "2027-01-13", { share: off }), person("b", 50_000), person("c", 99_000)];
  const [w] = pastWeeks(now, saved);
  assert.deepEqual([w!.from, w!.final, w!.points, w!.top.map((t) => t.id)], [MON, true, 7, ["a"]]);
  assert.deepEqual(weekly(now, saved).lastWeek, { from: MON, names: ["a"], points: 7 });
  const h = history(now, "a", saved);
  assert.deepEqual([h.weeksWon, h.points, h.weeks.find((x) => x.from === MON)!.steps], [1, 7, null]);
  assert.equal(history(now, "c", saved).points, 0);
  assert.equal(pastWeeks(now, [])[0]!.top[0]!.id, "c"); // without it, they would
});
test("weeks: someone who disconnects keeps their points, and someone removed keeps their place", () => {
  const [w] = pastWeeks([person("a", 0, "2027-01-13", { provider: null, days: [] }), person("b", 8000)], saved);
  assert.deepEqual(w!.top.map((t) => t.name), ["a"]);
  const [left] = pastWeeks([person("b", 8000)], saved);
  assert.deepEqual(left!.overall.map((r) => [r.name, r.points, r.rank]), [[GONE, 7, 1], ["b", 0, 2]]);
});
test("weeks: last week shows before it settles, and old saved ones never drop off", () => {
  assert.deepEqual(pastWeeks(at("2027-01-11"), []).map((w) => [w.from, w.final, w.settles]), [[MON, false, "2027-01-13"]]);
  assert.deepEqual(pastWeeks(at("2027-12-01"), saved).map((w) => [w.from, w.points]), [[MON, 7]]);
});
test("weeks: a week nobody won is saved but not listed", () => {
  assert.ok(saved.length > 1);
  assert.equal(pastWeeks(at("2027-01-13"), saved).length, 1);
});
