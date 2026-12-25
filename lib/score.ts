import { addDays } from "./dates.ts";
import type { DayRow, Metric, ProviderName } from "./types.ts";

export type Person = { id: string; name: string; provider: ProviderName | null; today: string; share: Record<Metric, boolean>; days: DayRow[] };
export type Entry = {
  id: string; name: string; rank: number; points: number;
  /** What the ranking uses: an average, or % away from the person's own usual. */
  score: number;
  /** This week's plain average (kg for weight: the latest reading). */
  raw: number;
};
export type Waiting = { id: string; name: string; reason: string };
export type Board = { metric: Metric; entries: Entry[]; waiting: Waiting[] };

const FIELD = { steps: "steps", sleep: "sleep_minutes", hrv: "hrv", rhr: "rhr", weight: "weight_kg" } as const;
const MIN_WEEK = 3;
const MIN_BASELINE = 10;
const PODIUM = [3, 2, 1];
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function values(p: Person, metric: Metric, from: string, to: string) {
  return p.days.filter((d) => d.day >= from && d.day <= to && d[FIELD[metric]] != null)
    .sort((a, b) => a.day.localeCompare(b.day)).map((d) => Number(d[FIELD[metric]]));
}

export function measure(p: Person, metric: Metric): { score: number; raw: number } | string {
  // The last 7 finished days. Today is left out because it is only part-way through.
  const end = addDays(p.today, -1), start = addDays(p.today, -7);
  if (metric === "weight") {
    const w = values(p, metric, addDays(p.today, -30), p.today);
    return w.length ? { raw: w.at(-1)!, score: w.at(-1)! - w[0]! } : "No weight recorded";
  }
  const week = values(p, metric, start, end);
  if (week.length < MIN_WEEK) return `Needs ${MIN_WEEK} days this week`;
  const raw = avg(week);
  if (metric === "steps" || metric === "sleep") return { raw, score: raw };
  const base = values(p, metric, addDays(p.today, -37), addDays(start, -1));
  if (base.length < MIN_BASELINE) return "Still learning their usual";
  return { raw, score: (raw / avg(base) - 1) * 100 };
}

export function board(people: Person[], metric: Metric): Board {
  const entries: Entry[] = [], waiting: Waiting[] = [];
  for (const p of people) {
    if (!p.share[metric]) continue; // unshared stats never leave the server
    if (!p.provider) { waiting.push({ id: p.id, name: p.name, reason: "Not connected yet" }); continue; }
    const m = measure(p, metric);
    if (typeof m === "string") waiting.push({ id: p.id, name: p.name, reason: m });
    else entries.push({ id: p.id, name: p.name, rank: 0, points: 0, ...m });
  }
  // Compare at the precision shown, so two people who look tied are tied.
  const step = metric === "steps" ? 1 : metric === "sleep" ? 1 : 0.1;
  const key = (e: Entry) => Math.round(e.score / step) * (metric === "rhr" ? -1 : 1);
  if (metric === "weight") entries.sort((a, b) => a.name.localeCompare(b.name)); // shown, never ranked
  else {
    entries.sort((a, b) => key(b) - key(a));
    entries.forEach((e, i) => {
      e.rank = i > 0 && key(e) === key(entries[i - 1]!) ? entries[i - 1]!.rank : i + 1;
      e.points = entries.length > 1 ? PODIUM[e.rank - 1] ?? 0 : 0;
    });
  }
  return { metric, entries, waiting };
}

export function overall(people: Person[], boards: Board[]) {
  const rows = people.map((p) => ({
    id: p.id, name: p.name, provider: p.provider, rank: 0,
    points: boards.reduce((n, b) => n + (b.entries.find((e) => e.id === p.id)?.points ?? 0), 0),
  })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i > 0 && r.points === rows[i - 1]!.points ? rows[i - 1]!.rank : i + 1; });
  return rows;
}
