import type { DayRow } from "../types.ts";

export type Workout = { kind: string; day: string; start: number; end: number; seconds?: number | null };

/** Steps already cover walks, and rest, chores and treatments aren't exercise even though some devices log them. */
const NOT_EXERCISE = /walk|meditat|breath|mindful|sauna|steam|ice bath|massage|commut|gaming|watching|cooking|clean|house ?work|parenting|stress work|\bnap\b/i;
export const isExercise = (kind: string) => {
  const name = kind.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return /wheelchair/i.test(name) || !NOT_EXERCISE.test(name);
};

/** Longer than this is nearly always a workout someone forgot to stop. Exactly six hours still counts. */
const LIMIT = 6 * 3_600_000;
const activeTime = (w: Workout) => (w.seconds ? Math.min(w.seconds * 1000, w.end - w.start) : w.end - w.start);
const isTooLong = (w: Workout) => activeTime(w) > LIMIT;

/** How many sessions a day were over the limit. */
export function tooLong(list: Workout[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of list) if (isExercise(w.kind) && isTooLong(w)) out.set(w.day, (out.get(w.day) ?? 0) + 1);
  return out;
}

/** Minutes per day, without sessions over the limit. Two apps logging the same session count once, and pauses are left out where the device says so. */
export function workoutMinutes(list: Workout[]): Map<string, number> {
  const groups: { day: string; end: number; span: number; active: number }[] = [];
  const good = list.filter((w) => isExercise(w.kind) && w.end > w.start && !isTooLong(w)).sort((a, b) => a.start - b.start);
  for (const w of good) {
    const length = w.end - w.start, active = activeTime(w);
    const last = groups.at(-1);
    if (last && w.start < last.end) {
      last.span += Math.max(0, w.end - last.end);
      last.end = Math.max(last.end, w.end);
      last.active += active;
    } else groups.push({ day: w.day, end: w.end, span: length, active });
  }
  const out = new Map<string, number>();
  for (const g of groups) out.set(g.day, (out.get(g.day) ?? 0) + Math.min(g.span, g.active) / 60_000);
  return new Map([...out].map(([d, m]) => [d, Math.min(1440, Math.round(m))]));
}

/** Every day asked about gets a number, so a rest day is a 0 and not a gap. */
export function everyDay(minutes: Map<string, number>, from: string, today: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let t = Date.parse(from); t <= Date.parse(today); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.set(day, minutes.get(day) ?? 0);
  }
  return out;
}
/** Someone who connected before workouts existed hasn't allowed them. Everything else should still sync. */
export async function optional<T>(what: string, work: Promise<T>): Promise<T | null> {
  try { return await work; } catch (e) {
    console.warn(`${what} skipped: ${e instanceof Error ? e.message : "unknown"}`);
    return null;
  }
}
/** Adds workouts to the other numbers. Pass null if they couldn't be read, and nothing is touched. */
export function withWorkouts(rows: DayRow[], list: Workout[] | null, from: string, today: string): DayRow[] {
  if (!list) return rows;
  const minutes = everyDay(workoutMinutes(list), from, today), long = tooLong(list);
  const add = (r: DayRow, m: number): DayRow => ({ ...r, workout_minutes: m, long_workouts: long.get(r.day) ?? 0 });
  const have = new Set(rows.map((r) => r.day));
  return [
    ...rows.map((r) => { const m = minutes.get(r.day); return m == null ? r : add(r, m); }),
    ...[...minutes].filter(([day]) => !have.has(day)).map(([day, m]) => add({ day }, m)),
  ];
}
