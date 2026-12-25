import { addDays } from "./dates.ts";
import type { DayRow, Metric, ProviderName } from "./types.ts";

export type Person = { id: string; name: string; provider: ProviderName | null; today: string; share: Record<Metric, boolean>; days: DayRow[] };
export type RaceMetric = "steps" | "sleep";
export type RaceRow = {
  id: string; name: string;
  /** null until they have at least half of the finished days. */
  rank: number | null;
  average: number | null;
  counted: number;
  wins: number;
  /** Today's running number, never scored. */
  soFar: number | null;
};
export type Race = { metric: RaceMetric; rows: RaceRow[]; winners: Record<string, string[]> };

const FIELD = { steps: "steps", sleep: "sleep_minutes", hrv: "hrv", rhr: "rhr" } as const;
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const min = (v: string[]) => v.reduce((a, b) => (a < b ? a : b));

export function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}
function value(p: Person, metric: Metric, day: string): number | null {
  const v = p.days.find((d) => d.day === day)?.[FIELD[metric]];
  return v == null ? null : Number(v);
}
/** Shares a rank between equal scores. Expects rows already sorted, best first. */
function ranks(scores: number[]): number[] {
  const out: number[] = [];
  scores.forEach((s, i) => out.push(i > 0 && s === scores[i - 1] ? out[i - 1]! : i + 1));
  return out;
}

/** `finished` holds only days that are over for everyone. Each is worth one point, and a tie gives one to each. */
export function race(people: Person[], metric: RaceMetric, finished: string[]): Race {
  const racers = people.filter((p) => p.provider && p.share[metric]);
  const winners: Record<string, string[]> = {};
  for (const day of finished) {
    const entries = racers.flatMap((p) => { const v = value(p, metric, day); return v == null ? [] : [{ id: p.id, v }]; });
    if (entries.length < 2) continue; // nobody to beat
    const best = Math.max(...entries.map((e) => e.v));
    winners[day] = entries.filter((e) => e.v === best).map((e) => e.id);
  }
  const rows: RaceRow[] = racers.map((p) => {
    const v = finished.flatMap((d) => value(p, metric, d) ?? []);
    return {
      id: p.id, name: p.name, rank: null, counted: v.length, average: v.length ? Math.round(avg(v)) : null,
      wins: Object.values(winners).filter((w) => w.includes(p.id)).length, soFar: value(p, metric, p.today),
    };
  });
  const ranked = rows.filter((r) => r.average != null && r.counted * 2 >= finished.length).sort((a, b) => b.average! - a.average!);
  ranks(ranked.map((r) => r.average!)).forEach((n, i) => { ranked[i]!.rank = n; });
  return { metric, winners, rows: [...ranked, ...rows.filter((r) => r.rank == null)] };
}

function table(people: Person[], races: Race[]) {
  const wins = (id: string, m: RaceMetric) => races.find((r) => r.metric === m)?.rows.find((r) => r.id === id)?.wins ?? 0;
  const rows = people.map((p) => {
    const steps = wins(p.id, "steps"), sleep = wins(p.id, "sleep");
    return { id: p.id, name: p.name, provider: p.provider, steps, sleep, points: steps + sleep, rank: 0 };
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  ranks(rows.map((r) => r.points)).forEach((n, i) => { rows[i]!.rank = n; });
  return rows;
}

export function weekly(people: Person[]) {
  // A day is over once it has ended for everyone, wherever they are.
  const today = people.length ? min(people.map((p) => p.today)) : new Date().toISOString().slice(0, 10);
  const monday = mondayOf(today);
  const week = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const days = week(monday), finished = days.filter((d) => d < today);
  const steps = race(people, "steps", finished), sleep = race(people, "sleep", finished);
  const before = week(addDays(monday, -7));
  const last = table(people, [race(people, "steps", before), race(people, "sleep", before)]).filter((r) => r.rank === 1 && r.points > 0);
  return {
    today, days, finished, steps, sleep,
    overall: table(people, [steps, sleep]),
    lastWeek: last.length ? { names: last.map((r) => r.name), points: last[0]!.points } : null,
    /** Daily steps for the chart, today included. */
    stepLines: people.filter((p) => p.provider && p.share.steps)
      .map((p) => ({ id: p.id, name: p.name, values: days.map((d) => (d <= p.today ? value(p, "steps", d) : null)) })),
  };
}

export type Vital = { value: number; night: "last" | "previous"; change: number | null };
/** Last night's reading against the person's own previous 30 days. Never compared between people. */
export function vital(p: Person, metric: "hrv" | "rhr"): Vital | null {
  for (const [back, night] of [[0, "last"], [1, "previous"]] as const) {
    const day = addDays(p.today, -back), v = value(p, metric, day);
    if (v == null) continue;
    const from = addDays(day, -30);
    const usual = p.days.filter((d) => d.day >= from && d.day < day && d[FIELD[metric]] != null).map((d) => Number(d[FIELD[metric]]));
    return { value: Math.round(v), night, change: usual.length >= 10 ? Math.round((v / avg(usual) - 1) * 100) : null };
  }
  return null;
}
