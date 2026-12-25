import { addDays, todayIn } from "./dates.ts";
import type { Person } from "./score.ts";
import type { ProviderName } from "./types.ts";

/** Invented people and numbers, the same on every load, used when there is no database. */
export function samplePeople(): Person[] {
  const today = todayIn("UTC");
  const make = (id: string, name: string, provider: ProviderName, seed: number,
    b: { steps: number; sleep: number; hrv: number; rhr: number; kg: number }, drift: { hrv: number; rhr: number; kg: number }, weight: boolean): Person => {
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    const days = Array.from({ length: 41 }, (_, i) => {
      const ago = 40 - i, recent = ago <= 7 ? 1 : 0;
      return {
        day: addDays(today, -ago),
        steps: Math.round((b.steps + r() * 2600) * (ago === 0 ? 0.45 : 1)),
        sleep_minutes: Math.round(b.sleep + r() * 45),
        hrv: Math.round(b.hrv * (1 + recent * drift.hrv) + r() * 5),
        rhr: Math.round(b.rhr * (1 + recent * drift.rhr) + r() * 2),
        weight_kg: Math.round((b.kg + (drift.kg * i) / 40 + r() * 0.2) * 10) / 10,
      };
    });
    return { id, name, provider, today, days, share: { steps: true, sleep: true, hrv: true, rhr: true, weight } };
  };
  return [
    make("a", "Alex", "whoop", 11, { steps: 8900, sleep: 418, hrv: 64, rhr: 53, kg: 81.6 }, { hrv: 0.07, rhr: -0.03, kg: -1.4 }, true),
    make("b", "Sam", "oura", 29, { steps: 9700, sleep: 462, hrv: 48, rhr: 57, kg: 63 }, { hrv: -0.05, rhr: 0.01, kg: 0 }, false),
    make("c", "Jo", "garmin", 47, { steps: 10900, sleep: 437, hrv: 36, rhr: 61, kg: 68.2 }, { hrv: 0.12, rhr: -0.05, kg: -0.5 }, true),
  ];
}
