import { addDays } from "./dates.ts";
import type { DayRow, Metric, ProviderName } from "./types.ts";

export type Person = { id: string; name: string; provider: ProviderName | null; today: string; share: Record<Metric, boolean>; days: DayRow[] };
export type RaceMetric = "steps" | "workouts" | "sleep";
export type RaceRow = {
  id: string; name: string;
  /** null until they have at least half of the finished days. */
  rank: number | null;
  /** Average per finished day. For workouts, the week's total so far. */
  score: number | null;
  counted: number;
  wins: number;
  /** Today's running number, never scored. */
  soFar: number | null;
  /** Workouts this week that were too long to count. */
  tooLong: number;
};
export type Race = { metric: RaceMetric; rows: RaceRow[]; winners: Record<string, string[]> };

const FIELD = { steps: "steps", workouts: "workout_minutes", sleep: "sleep_minutes", hrv: "hrv", rhr: "rhr" } as const;
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const min = (v: string[]) => v.reduce((a, b) => (a < b ? a : b));

export function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}
function value(p: Person, metric: Metric, day: string): number | null {
  const v = p.days.find((d) => d.day === day)?.[FIELD[metric]];
  return v == null ? null : Number(v);
}
/** Anyone whose device sends workouts. For them, a day without one is a rest day and not missing data. */
export const sendsWorkouts = (p: Person) => p.days.some((d) => d.workout_minutes != null);
/** Shares a rank between equal scores. Expects rows already sorted, best first. */
function ranks(scores: number[]): number[] {
  const out: number[] = [];
  scores.forEach((s, i) => out.push(i > 0 && s === scores[i - 1] ? out[i - 1]! : i + 1));
  return out;
}

/** `finished` holds only days that are over for everyone. Each is worth one point, and a tie gives one to each. `days` is the whole week. */
export function race(people: Person[], metric: RaceMetric, finished: string[], days = finished): Race {
  const workouts = metric === "workouts";
  const read = (p: Person, day: string) => value(p, metric, day) ?? (workouts && sendsWorkouts(p) ? 0 : null);
  const racers = people.filter((p) => p.provider && p.share[metric]);
  const winners: Record<string, string[]> = {};
  for (const day of finished) {
    const entries = racers.flatMap((p) => { const v = read(p, day); return v == null ? [] : [{ id: p.id, v }]; });
    if (entries.length < 2) continue; // nobody to beat
    const best = Math.max(...entries.map((e) => e.v));
    if (workouts && !best) continue; // a rest day for everyone
    winners[day] = entries.filter((e) => e.v === best).map((e) => e.id);
  }
  const rows: RaceRow[] = racers.map((p) => {
    const v = (workouts ? days.filter((d) => d <= p.today) : finished).flatMap((d) => read(p, d) ?? []);
    return {
      id: p.id, name: p.name, rank: null, counted: v.length, score: !v.length ? null : workouts ? v.reduce((a, b) => a + b, 0) : Math.round(avg(v)),
      wins: Object.values(winners).filter((w) => w.includes(p.id)).length, soFar: value(p, metric, p.today),
      tooLong: workouts ? p.days.filter((d) => days.includes(d.day) && d.day <= p.today).reduce((n, d) => n + (d.long_workouts ?? 0), 0) : 0,
    };
  });
  const ranked = rows.filter((r) => (workouts ? !!r.score : r.score != null && r.counted * 2 >= finished.length)).sort((a, b) => b.score! - a.score!);
  ranks(ranked.map((r) => r.score!)).forEach((n, i) => { ranked[i]!.rank = n; });
  return { metric, winners, rows: [...ranked, ...rows.filter((r) => r.rank == null)] };
}

function table(people: Person[], races: Race[]) {
  const wins = (id: string, m: RaceMetric) => races.find((r) => r.metric === m)?.rows.find((r) => r.id === id)?.wins ?? 0;
  const rows = people.map((p) => {
    const steps = wins(p.id, "steps"), workouts = wins(p.id, "workouts"), sleep = wins(p.id, "sleep");
    return { id: p.id, name: p.name, provider: p.provider, steps, workouts, sleep, points: steps + workouts + sleep, rank: 0 };
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  ranks(rows.map((r) => r.points)).forEach((n, i) => { rows[i]!.rank = n; });
  return rows;
}

/** Workouts joined the score this week. Earlier weeks keep the result they had. */
const WORKOUTS_FROM = "2026-12-21";

export function weekly(people: Person[]) {
  // A day is over once it has ended for everyone, wherever they are.
  const today = people.length ? min(people.map((p) => p.today)) : new Date().toISOString().slice(0, 10);
  const monday = mondayOf(today);
  const week = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const days = week(monday), finished = days.filter((d) => d < today);
  const steps = race(people, "steps", finished), workouts = race(people, "workouts", finished, days), sleep = race(people, "sleep", finished);
  const before = week(addDays(monday, -7));
  const last = table(people, [race(people, "steps", before), ...(before[0]! >= WORKOUTS_FROM ? [race(people, "workouts", before)] : []), race(people, "sleep", before)]).filter((r) => r.rank === 1 && r.points > 0);
  return {
    today, days, finished, steps, workouts, sleep,
    overall: table(people, [steps, workouts, sleep]),
    lastWeek: last.length ? { names: last.map((r) => r.name), points: last[0]!.points } : null,
    /** Daily steps for the chart, today included. */
    stepLines: people.filter((p) => p.provider && p.share.steps)
      .map((p) => ({ id: p.id, name: p.name, values: days.map((d) => (d <= p.today ? value(p, "steps", d) : null)) })),
  };
}

export type Vital = { value: number; night: "last" | "previous" | "week"; change: number | null };
/** Last night's reading, or a week's average for Apple HRV, against the person's own previous 30 days. Never compared between people. */
export function vital(p: Person, metric: "hrv" | "rhr"): Vital | null {
  const between = (from: number, to: number) => p.days
    .filter((d) => d.day >= addDays(p.today, -from) && d.day <= addDays(p.today, -to) && d[FIELD[metric]] != null).map((d) => Number(d[FIELD[metric]]));
  if (metric === "hrv" && p.provider === "apple") {
    // An Apple Watch takes a few short readings at odd moments, so one day jumps about. A week is steadier.
    const week = between(7, 1), usual = between(37, 8);
    if (week.length < 3) return null;
    return { value: Math.round(avg(week)), night: "week", change: usual.length >= 10 ? Math.round((avg(week) / avg(usual) - 1) * 100) : null };
  }
  for (const [back, night] of [[0, "last"], [1, "previous"]] as const) {
    const day = addDays(p.today, -back), v = value(p, metric, day);
    if (v == null) continue;
    const from = addDays(day, -30);
    const usual = p.days.filter((d) => d.day >= from && d.day < day && d[FIELD[metric]] != null).map((d) => Number(d[FIELD[metric]]));
    return { value: Math.round(v), night, change: usual.length >= 10 ? Math.round((v / avg(usual) - 1) * 100) : null };
  }
  return null;
}
