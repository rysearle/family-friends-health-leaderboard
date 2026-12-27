import { addDays, todayIn } from "./dates.ts";
import type { Cheer } from "./cheers.ts";
import { CHEERS } from "./messages.ts";
import type { Pod } from "./pods.ts";
import type { DayWin, Person } from "./score.ts";
import type { ProviderName } from "./types.ts";

/** Invented people and numbers, the same on every load, used when there is no database. */
export function samplePeople(pod = "family"): Person[] {
  const today = todayIn("UTC");
  const make = (id: string, name: string, provider: ProviderName, seed: number,
    b: { steps: number; rest: number; sleep: number; hrv: number; rhr: number }, drift: { hrv: number; rhr: number }): Person => {
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    const days = Array.from({ length: 41 }, (_, i) => {
      const ago = 40 - i, recent = ago <= 1 ? 1 : 0;
      return {
        day: addDays(today, -ago),
        steps: Math.round((b.steps + r() * 4200) * (ago === 0 ? 0.45 : 1)),
        workout_minutes: r() > b.rest ? Math.round(45 + r() * 25) : 0,
        sleep_minutes: Math.round(b.sleep + r() * 70),
        hrv: Math.round(b.hrv * (1 + recent * drift.hrv) + r() * 5),
        rhr: Math.round(b.rhr * (1 + recent * drift.rhr) + r() * 2),
      };
    });
    return { id, name, provider, today, days, share: { steps: true, workouts: true, sleep: true, hrv: true, rhr: true } };
  };
  const all = [
    make("a", "Alex", "whoop", 11, { steps: 8900, rest: -0.2, sleep: 418, hrv: 64, rhr: 53 }, { hrv: 0.07, rhr: -0.03 }),
    make("b", "Sam", "oura", 29, { steps: 9700, rest: 0.4, sleep: 462, hrv: 48, rhr: 57 }, { hrv: -0.05, rhr: 0.01 }),
    make("c", "Jo", "garmin", 47, { steps: 9900, rest: 0.1, sleep: 437, hrv: 36, rhr: 61 }, { hrv: 0.12, rhr: -0.05 }),
  ];
  return pod === "friends" ? all.filter((p) => p.id !== "b") : all;
}
export const SAMPLE_PODS: Pod[] = [{ id: "family", name: "Family", code: "sample", owner: "a", people: 3 }, { id: "friends", name: "Sunday runners", code: "sample", owner: "c", people: 2 }];

/** The other two each react to the first win. */
export const sampleCheers = (wins: DayWin[]): Cheer[] => wins.slice(0, 1).flatMap((w) => ["a", "b", "c"].filter((id) => !w.ids.includes(id))
  .map((id, i) => ({ member_id: id, day: w.day, metric: w.metric, emoji: CHEERS[i]![0], winners: [...w.ids].sort().join(",") })));
