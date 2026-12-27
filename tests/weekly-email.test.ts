import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "../lib/dates.ts";
import { looks } from "../lib/looks.ts";
import { dayWins, pastWeeks, type Person } from "../lib/score.ts";
import { compose, fact, type PodWeek } from "../lib/weekly-email.ts";

const MON = "2027-02-01", TODAY = "2027-02-08"; // a Monday
const share = { steps: true, workouts: true, sleep: true, hrv: true, rhr: true };
/** `won` is how many days of each week, newest first, that a wins. b wins the rest. */
const pair = (won: number[]): Person[] => ["a", "b"].map((id) => ({
  id, name: id.toUpperCase(), provider: "oura", today: TODAY, share,
  days: won.flatMap((n, w) => Array.from({ length: 7 }, (_, d) => ({ day: addDays(MON, d - 7 * w), steps: (d < n) === (id === "a") ? 9123 : 4567 }))),
}));
const weeks = (won: number[]) => pastWeeks(pair(won), []);
const result = (name: string, people: Person[], cheers: PodWeek["cheers"] = []): PodWeek => ({ pod: { id: name.replace(/\W/g, ""), name }, weeks: pastWeeks(people, []), look: looks(people), cheers });
const mail = (id: string, won = [5, 2], cheers: PodWeek["cheers"] = [], people = pair(won)) =>
  compose({ me: people.find((p) => p.id === id)!, results: [result("Family", people, cheers)], url: "https://example.com", stop: "https://example.com/stop" });

test("email: the fun fact", () => {
  assert.equal(fact(weeks([5, 6, 4, 1])), "That’s 3 weeks in a row for A.");
  assert.equal(fact(weeks([5, 0, 0])), "It’s A’s first win.");
  assert.equal(fact(weeks([4, 0, 6])), "The closest week yet, decided by 1 point.");
  assert.equal(fact(weeks([7, 3, 5])), "The biggest win yet, by 7 points.");
  assert.equal(fact(weeks([5])), "B was 3 points behind.");
  assert.equal(fact([]), null);
});
test("email: speaks to whoever gets it", () => {
  assert.equal(mail("a").subject, "You won the week");
  assert.equal(mail("b").subject, "A won the week");
  assert.match(mail("a").text, /You got 5 points: 5 for steps\./);
  assert.match(mail("b", [7, 1]).text, /No points for you this time/);
  assert.match(mail("b").text, /Late uploads can still change this until 10 Feb/);
});
test("email: no health numbers, and names can't add code", () => {
  const people = pair([5, 2]); people[0]!.name = `<img src=x onerror="1">`;
  const m = mail("b", [5, 2], [], people);
  assert.equal(/9123|9,123|4567|4,567/.test(m.html + m.text), false);
  assert.equal(m.html.includes("<img src=x"), false);
});
test("email: counts cheers for your own wins only, from other people", () => {
  const c = (member_id: string, day: string, winners: string) => ({ member_id, day, metric: "steps" as const, emoji: "🔥", winners });
  assert.match(mail("a", [5, 2], [c("b", MON, "a"), c("b", addDays(MON, 6), "b"), c("b", addDays(MON, 1), "b"), c("a", MON, "a")]).text, /Your wins got 1 cheer\./);
});
test("wins: one for each point, and none for a day still going", () => {
  assert.deepEqual(dayWins(pair([5]), [], [MON, addDays(MON, 6), TODAY]), [{ day: MON, metric: "steps", ids: ["a"] }, { day: addDays(MON, 6), metric: "steps", ids: ["b"] }]);
});
test("email: one email covers several pods, each by name", () => {
  const people = pair([5, 2]), m = compose({ me: people[0]!, results: [result("Family", people), result("<b>Runners", pair([1, 6]))], url: "https://example.com", stop: "https://example.com/stop" });
  assert.equal(m.subject, "Who won the week in your pods");
  assert.match(m.text, /FAMILY\n\nYou won the week[^]*RUNNERS\n\nB won the week/);
  assert.equal(m.html.includes("<b>Runners"), false);
  assert.match(m.text, /https:\/\/example\.com\/open\/Family\/2027-02-01/);
});
