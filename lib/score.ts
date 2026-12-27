import { addDays } from "./dates.ts";
import type { DayRow, Metric, ProviderName } from "./types.ts";

export type Person = { id: string; name: string; shape?: number | null; colour?: number | null; provider: ProviderName | null; today: string; share: Record<Metric, boolean>; days: DayRow[];
  /** The day they joined this pod. Nothing earlier scores. */
  from?: string | null };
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
/** Who won each day, by member id. */
export type Wins = Record<string, string[]>;
/** A settled week's points, which nothing can change afterwards. Holds no health numbers. */
export type SavedWeek = { monday: string; winners: Partial<Record<RaceMetric, Wins>> };
export type Race = { metric: RaceMetric; rows: RaceRow[]; winners: Wins };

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

/** `finished` holds only days that are over for everyone. Each is worth one point, and a tie gives one to each. `days` is the whole week. `saved` replaces the winners once a week is settled. */
export function race(people: Person[], metric: RaceMetric, finished: string[], days = finished, saved?: Wins): Race {
  const workouts = metric === "workouts";
  const read = (p: Person, day: string) => p.from && day < p.from ? null : value(p, metric, day) ?? (workouts && sendsWorkouts(p) ? 0 : null);
  const racers = people.filter((p) => p.provider && p.share[metric]);
  const winners: Wins = { ...saved };
  if (!saved) for (const day of finished) {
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

export const GONE = "Someone who left";
function table(people: Person[], races: Race[]) {
  const wins = (id: string, m: RaceMetric) => Object.values(races.find((r) => r.metric === m)?.winners ?? {}).filter((w) => w.includes(id)).length;
  // Someone removed since then keeps their place, so nobody else moves up.
  const gone = new Set(races.flatMap((r) => Object.values(r.winners).flat()).filter((id) => !people.some((p) => p.id === id)));
  const rows = [...people, ...[...gone].map((id) => ({ id, name: GONE, provider: null }))].map((p) => {
    const steps = wins(p.id, "steps"), workouts = wins(p.id, "workouts"), sleep = wins(p.id, "sleep");
    return { id: p.id, name: p.name, provider: p.provider, steps, workouts, sleep, points: steps + workouts + sleep, rank: 0 };
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  ranks(rows.map((r) => r.points)).forEach((n, i) => { rows[i]!.rank = n; });
  return rows;
}

/** Workouts joined the score this week. Earlier weeks keep the result they had. */
const WORKOUTS_FROM = "2026-12-21";

/** A day is over once it has ended for everyone, wherever they are. */
export const sharedToday = (people: Person[]) => (people.length ? min(people.map((p) => p.today)) : new Date().toISOString().slice(0, 10));

function weekOf(people: Person[], monday: string, today: string, saved: SavedWeek[] = []) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), finished = days.filter((d) => d < today);
  const s = saved.find((w) => w.monday === monday), kept = (m: RaceMetric) => s && (s.winners[m] ?? {});
  const steps = race(people, "steps", finished, days, kept("steps")), workouts = race(people, "workouts", finished, days, kept("workouts"));
  const sleep = race(people, "sleep", finished, days, kept("sleep"));
  const scored = [steps, ...(monday >= WORKOUTS_FROM ? [workouts] : []), sleep];
  return { days, finished, steps, workouts, sleep, scored, overall: table(people, scored) };
}

export const HISTORY_WEEKS = 8;
/** Devices can upload late, so a week settles two days after it ends. */
const SETTLE_DAYS = 2;
const settles = (monday: string) => addDays(monday, 7 + SETTLE_DAYS);

/** Weeks that have settled but aren't saved yet. */
export function toSave(people: Person[], saved: SavedWeek[]): SavedWeek[] {
  if (!people.length) return [];
  const today = sharedToday(people), monday = mondayOf(today);
  return Array.from({ length: HISTORY_WEEKS }, (_, i) => addDays(monday, -7 * (i + 1)))
    .filter((m) => today >= settles(m) && !saved.some((s) => s.monday === m))
    .map((m) => ({ monday: m, winners: Object.fromEntries(weekOf(people, m, today).scored.map((r) => [r.metric, r.winners])) }));
}

export type DayWin = { day: string; metric: RaceMetric; ids: string[] };
/** Each point won on the given days, in the order given. */
export function dayWins(people: Person[], saved: SavedWeek[], days: string[]): DayWin[] {
  const today = sharedToday(people);
  return days.flatMap((day) => weekOf(people, mondayOf(day), today, saved).scored.flatMap((r) => (r.winners[day]?.length ? [{ day, metric: r.metric, ids: r.winners[day]! }] : [])));
}

/** Finished weeks that somebody won, newest first. */
export function pastWeeks(people: Person[], saved: SavedWeek[]) {
  const today = sharedToday(people), monday = mondayOf(today);
  const recent = Array.from({ length: HISTORY_WEEKS }, (_, i) => addDays(monday, -7 * (i + 1)));
  return [...new Set([...recent, ...saved.map((s) => s.monday)])].filter((m) => m < monday).sort().reverse().flatMap((from) => {
    const w = weekOf(people, from, today, saved), top = w.overall.filter((r) => r.rank === 1 && r.points > 0);
    if (!top.length) return [];
    const there = (id: string) => people.find((p) => p.id === id)?.days.some((d) => w.days.includes(d.day) && (["steps", "workout_minutes", "sleep_minutes"] as const).some((k) => d[k] != null));
    return [{
      ...w, from, to: w.days[6]!, settles: settles(from), final: today >= settles(from), top, points: top[0]!.points,
      // Leaves out anyone who hadn't joined yet.
      overall: w.overall.filter((r) => r.points > 0 || there(r.id)),
    }];
  });
}

export function weekly(people: Person[], saved: SavedWeek[] = []) {
  const today = sharedToday(people), monday = mondayOf(today);
  const { days, finished, steps, workouts, sleep, overall } = weekOf(people, monday, today);
  const last = weekOf(people, addDays(monday, -7), today, saved).overall.filter((r) => r.rank === 1 && r.points > 0);
  return {
    today, days, finished, steps, workouts, sleep,
    overall,
    lastWeek: last.length ? { from: addDays(monday, -7), names: last.map((r) => r.name), points: last[0]!.points } : null,
    /** Daily steps for the chart, today included. */
    stepLines: people.filter((p) => p.provider && p.share.steps)
      .map((p) => ({ id: p.id, name: p.name, values: days.map((d) => (d <= p.today ? value(p, "steps", d) : null)) })),
  };
}

/** One person's recent weeks, newest first, scored against everyone else. Anything they don't share is left out. */
export function history(people: Person[], id: string, saved: SavedWeek[] = []) {
  const p = people.find((x) => x.id === id)!, today = sharedToday(people), monday = mondayOf(today);
  const oldest = addDays(monday, -7 * (HISTORY_WEEKS - 1));
  const shared = (["steps", "workouts", "sleep"] as const).filter((m) => p.share[m]);
  const mine = p.days.filter((d) => d.day >= oldest && d.day >= (p.from ?? "") && d.day <= p.today && shared.some((m) => d[FIELD[m]] != null));
  const won = new Set<string>();
  const weeks = Array.from({ length: HISTORY_WEEKS }, (_, i) => addDays(monday, -7 * i)).flatMap((from) => {
    const w = weekOf(people, from, today, saved), row = w.overall.find((r) => r.id === id)!;
    if (!mine.some((d) => mondayOf(d.day) === from) && !row.points && from !== monday) return [];
    for (const r of w.scored) for (const [day, ids] of Object.entries(r.winners)) if (ids.includes(id)) won.add(day);
    const score = (r: Race) => r.rows.find((x) => x.id === id)?.score ?? null;
    return [{
      from, current: from === monday, points: row.points, rank: row.rank, won: from !== monday && row.rank === 1 && row.points > 0,
      steps: score(w.steps), workouts: score(w.workouts), sleep: score(w.sleep),
    }];
  });
  const best = (m: RaceMetric) => {
    if (!p.share[m]) return null;
    const top = mine.filter((d) => Number(d[FIELD[m]] ?? 0) > 0).sort((a, b) => Number(b[FIELD[m]]) - Number(a[FIELD[m]]) || (a.day < b.day ? 1 : -1))[0];
    return top ? { day: top.day, value: Number(top[FIELD[m]]) } : null;
  };
  let streak = 0;
  for (let d = addDays(today, -1); won.has(d); d = addDays(d, -1)) streak++;
  return {
    weeks, streak, weeksWon: weeks.filter((w) => w.won).length, points: weeks.reduce((n, w) => n + w.points, 0),
    best: { steps: best("steps"), workouts: best("workouts"), sleep: best("sleep") },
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
