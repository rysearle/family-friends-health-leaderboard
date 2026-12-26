import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "../lib/dates.ts";
import { canPick, looks, taken } from "../lib/looks.ts";
import { history, weekly, type Person } from "../lib/score.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
const list = (m: ReturnType<typeof looks>) => [...m].sort(([a], [b]) => Number(a) - Number(b)).map(([, l]) => `${l.shape}${l.colour}`);
test("looks: nobody moves until someone picks, and even 36 people all differ", () => {
  assert.deepEqual(list(looks(ids(6))), ["00", "11", "22", "33", "44", "55"]);
  assert.equal(new Set(list(looks(ids(36)))).size, 36);
  assert.equal(looks(ids(40)).size, 40);
});
test("looks: a pick stands, and only the person it clashes with moves", () => {
  assert.deepEqual(list(looks([{ id: "0" }, { id: "1", shape: 0, colour: 0 }, { id: "2" }])), ["11", "00", "22"]);
  assert.deepEqual(list(looks([{ id: "0", shape: 9, colour: -1 }, { id: "1" }])), ["00", "11"]); // nonsense is ignored
});
test("looks: the first to pick keeps it, but nobody is ever stuck", () => {
  const others = [{ id: "a", shape: 1, colour: 2 }, { id: "b" }];
  assert.deepEqual([canPick({ shape: 1, colour: 3 }, others), canPick({ shape: 3, colour: 2 }, others), canPick({ shape: 3, colour: 3 }, others), canPick({ shape: 6, colour: 0 }, others)], [false, false, true, false]);
  const full = ids(6).map((p, i) => ({ ...p, shape: i, colour: i }));
  assert.equal(taken(full).colour.size, 0);
  assert.deepEqual([canPick({ shape: 0, colour: 0 }, full), canPick({ shape: 0, colour: 1 }, full)], [false, true]);
});

const TODAY = "2027-01-14"; // a Thursday
const person = (id: string, steps: Record<string, number>, over: Partial<Person> = {}): Person => ({
  id, name: id, provider: "oura", today: TODAY, share: { steps: true, workouts: true, sleep: true, hrv: true, rhr: true },
  days: Object.entries(steps).map(([day, n]) => ({ day, steps: n })), ...over,
});
const run = (from: string, n: number, steps: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(from, i), steps]));
test("history: weeks won, points, streak and best day", () => {
  const a = person("a", { ...run("2027-01-04", 7, 9000), ...run("2027-01-11", 3, 7000), "2027-01-14": 20000 });
  const b = person("b", { ...run("2027-01-04", 7, 8000), "2027-01-11": 9000, ...run("2027-01-12", 2, 1000) });
  const h = history([a, b], "a");
  assert.deepEqual(h.weeks.map((w) => [w.from, w.points, w.won, w.steps]), [["2027-01-11", 2, false, 7000], ["2027-01-04", 7, true, 9000]]);
  assert.deepEqual([h.weeksWon, h.points, h.streak], [1, 9, 2]);
  assert.deepEqual(h.best, { steps: { day: "2027-01-14", value: 20000 }, workouts: null, sleep: null });
  assert.equal(h.weeks[0]!.points, weekly([a, b]).overall.find((r) => r.id === "a")!.points);
});
test("history: what isn't shared never shows", () => {
  const a = person("a", run("2027-01-04", 7, 9000), { share: { steps: false, workouts: false, sleep: true, hrv: true, rhr: true } });
  const h = history([a, person("b", run("2027-01-04", 7, 10))], "a");
  assert.equal(JSON.stringify(h).includes("9000"), false);
  assert.deepEqual([h.points, h.streak, h.best.steps, h.weeks.length], [0, 0, null, 1]);
});
test("history: weeks from before workouts scored don't count them", () => {
  const w = (id: string, m: number) => person(id, {}, { days: [{ day: "2026-12-15", workout_minutes: m }, { day: "2026-12-22", workout_minutes: m }] });
  assert.deepEqual(history([w("a", 60), w("b", 30)], "a").weeks.map((x) => x.points), [0, 1, 0]);
});
test("history: someone new, with nothing yet", () => {
  const h = history([person("a", {}, { provider: null })], "a");
  assert.deepEqual([h.weeks.length, h.points, h.streak, h.weeksWon], [1, 0, 0, 0]);
});
