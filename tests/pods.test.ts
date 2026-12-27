import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "../lib/dates.ts";
import { looks } from "../lib/looks.ts";
import { podName } from "../lib/pods.ts";
import { history, pastWeeks, toSave, weekly, type Person } from "../lib/score.ts";

const MON = "2027-02-01", TODAY = "2027-02-05"; // a Friday
const someone = (id: string, steps: number, from: string | null = null): Person => ({
  id, name: id, provider: "oura", today: TODAY, from, share: { steps: true, workouts: true, sleep: true, hrv: true, rhr: true },
  days: Array.from({ length: 30 }, (_, i) => ({ day: addDays(TODAY, -i), steps })),
});
const points = (people: Person[]) => Object.fromEntries(weekly(people).overall.map((r) => [r.id, r.points]));

test("pods: a newcomer's earlier days never score, and nobody else's change", () => {
  assert.deepEqual(points([someone("a", 9000), someone("b", 5000)]), { a: 4, b: 0 });
  assert.deepEqual(points([someone("a", 9000), someone("b", 5000), someone("c", 20000, addDays(MON, 2))]), { a: 2, b: 0, c: 2 });
});
test("pods: past weeks stay as they were when someone joins", () => {
  const before = pastWeeks([someone("a", 9000), someone("b", 5000)], []), after = pastWeeks([someone("a", 9000), someone("b", 5000), someone("c", 20000, MON)], []);
  assert.deepEqual(after.map((w) => [w.from, w.top.map((t) => t.id), w.points]), before.map((w) => [w.from, w.top.map((t) => t.id), w.points]));
});
test("pods: a new pod has no history, even with a month of data behind everyone", () => {
  const people = [someone("a", 9000, TODAY), someone("b", 5000, TODAY)];
  assert.deepEqual([pastWeeks(people, []).length, points(people)], [0, { a: 0, b: 0 }]);
  assert.deepEqual(toSave(people, []).flatMap((w) => Object.values(w.winners).flatMap((x) => Object.keys(x!))), []);
  assert.deepEqual([history(people, "a").weeks.length, history(people, "a").best.steps?.day], [1, TODAY]);
});
test("looks: the same colour picked in two pods is told apart where they meet", () => {
  const a = { id: "a", shape: 0, colour: 2 }, b = { id: "b", shape: 3, colour: 2 };
  assert.deepEqual([looks([b]).get("b"), looks([a, b]).get("a")], [{ shape: 3, colour: 2 }, { shape: 0, colour: 2 }]);
  const moved = looks([a, b]).get("b")!;
  assert.equal(moved.shape, 3); // keeps the shape they chose
  assert.notEqual(moved.colour, 2);
});
test("looks: with every colour picked, sharing one is fine", () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ id: String(i), shape: i, colour: i }));
  assert.deepEqual(looks([...six, { id: "x", shape: 1, colour: 0 }]).get("x"), { shape: 1, colour: 0 });
});
test("pods: names are tidied", () => {
  assert.equal(podName("  Sunday   runners "), "Sunday runners");
  assert.equal(podName(" "), "");
});
