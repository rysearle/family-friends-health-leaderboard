import type { DayRow } from "../types.ts";
import { tooLong, workoutMinutes, type Workout } from "./workouts.ts";

/** The message goes back to the person's phone, so it says what to change. */
export class AppleInputError extends Error {}

const MIN = 60_000, MAX_ROWS = 20_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Apple puts a narrow space before AM and PM. */
const plainSpaces = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, " ");

/** Shortcuts turns a list into text with one item per line. Real lists are fine too. */
function list(v: unknown): string[] {
  const items = Array.isArray(v) ? v.map(String) : typeof v === "string" || typeof v === "number" ? String(v).split(/\r?\n/) : [];
  const clean = items.map((s) => plainSpaces(s).trim()).filter(Boolean);
  if (clean.length > MAX_ROWS) throw new AppleInputError("That is too much data at once. Ask for fewer days.");
  return clean;
}

/**
 * Reads the clock time as written, ignoring any offset. The day a person's own phone shows is the day we want,
 * and lengths of time come out the same.
 */
export function wallClock(text: string): number | null {
  const s = plainSpaces(text);
  // ISO 8601, and "2026-11-25, 7:39 AM", which is how an iPhone set to Canada writes it
  const iso = /^(\d{4})-(\d\d)-(\d\d)(?:(?:T|,? at |,? )(\d{1,2}):(\d\d)(?::(\d\d))?(?:[.,]\d+)?(?: ?([ap])\.?m)?)?/i.exec(s);
  if (iso) {
    const h = +(iso[4] ?? 0), half = iso[7]?.toLowerCase();
    return Date.UTC(+iso[1]!, +iso[2]! - 1, +iso[3]!, half ? (h % 12) + (half === "p" ? 12 : 0) : h, +(iso[5] ?? 0), +(iso[6] ?? 0));
  }
  // "Jan 20, 2026 at 12:18 AM" and "20 Jan 2026 at 00:18", in case the date format was left alone
  const us = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4}),?(?: at)? (\d{1,2}):(\d\d)(?::\d\d)? ?([ap])?/i.exec(s);
  const uk = /^(\d{1,2}) ([a-z]{3})[a-z]*\.?,? (\d{4}),?(?: at)? (\d{1,2}):(\d\d)(?::\d\d)? ?([ap])?/i.exec(s);
  const m = us ? { mon: us[1]!, day: us[2]!, rest: us } : uk ? { mon: uk[2]!, day: uk[1]!, rest: uk } : null;
  const month = m ? MONTHS.indexOf(m.mon.toLowerCase()) : -1;
  if (!m || month < 0) return null;
  let hour = +m.rest[4]!;
  const half = m.rest[6]?.toLowerCase();
  if (half) hour = (hour % 12) + (half === "p" ? 12 : 0);
  return Date.UTC(+m.rest[3]!, month, +m.day, hour, +m.rest[5]!);
}
export function amount(s: string): number | null {
  const n = /^[\d.,]+/.exec(s)?.[0];
  if (!n) return null;
  const v = Number(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n) ? n.replaceAll(",", "") : n.replace(",", "."));
  return Number.isFinite(v) ? v : null;
}
const FIELDS = ["steps_start", "steps_end", "steps_value", "steps_source", "sleep_start", "sleep_end", "sleep_value", "hrv_start", "hrv_value", "rhr_start", "rhr_value"];

/** Forgives capitals, spaces and dashes in field names, which are easy to get wrong on a phone. */
export function tidyNames(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).map(([k, v]) => [k.trim().toLowerCase().replace(/[\s-]+/g, "_"), v]));
}

/** Says what arrived when none of it could be used, so the person can see which step to fix. */
export function explain(body: Record<string, unknown>, earliest: string): string {
  const names = Object.keys(body);
  if (!names.length) return "The request arrived with no fields in it. In Get Contents of URL, set Request Body to JSON and add the fields there.";
  const lines = names.slice(0, 15).map((k) => {
    const name = k.slice(0, 30) || "(no name)";
    if (!FIELDS.includes(k)) return `${name}: not a name I know`;
    const v = body[k];
    if (v && typeof v === "object" && !Array.isArray(v)) return `${name}: wrong type, choose Text`;
    const items = list(v);
    return items.length ? `${name}: ${items.length} sent, first is "${items[0]!.slice(0, 40)}"` : `${name}: empty`;
  });
  const known = names.filter((k) => FIELDS.includes(k));
  const tip = !known.length ? `Field names should look like ${FIELDS[0]}.`
    : known.every((k) => !list(body[k]).length) ? "The fields are there but empty. Check each one holds the Health Samples from its own Find action, and that Shortcuts can read Health."
    : `Readings need to be dated ${earliest} or later, and be sensible numbers.`;
  return `Nothing could be saved. This is what arrived:\n${lines.join("\n")}\n\n${tip}`;
}
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

function columns(name: string, body: Record<string, unknown>, keys: string[]): string[][] {
  const cols = keys.map((k) => list(body[`${name}_${k}`]));
  if (cols.every((c) => !c.length)) return [];
  if (cols.some((c) => c.length !== cols[0]!.length)) {
    throw new AppleInputError(`The ${name} lists don't match: ${keys.map((k, i) => `${name}_${k} has ${cols[i]!.length}`).join(", ")}. Check each field uses the ${name} samples.`);
  }
  return cols[0]!.map((_, i) => cols.map((c) => c[i]!));
}
function when(name: string, s: string, needsTime = false): number {
  const t = wallClock(s);
  if (t != null && needsTime && !/\d:\d\d/.test(s)) throw new AppleInputError(`The ${name} dates have no time in them, like "${s.slice(0, 40)}". Tap the date in that field and turn the time on.`);
  if (t == null) throw new AppleInputError(`Couldn't read the ${name} date "${s.slice(0, 40)}". Set its date format to ISO 8601 with the time included.`);
  return t;
}

type Span = [number, number];
function merge(spans: Span[], gap = 0): Span[] {
  const out: Span[] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/**
 * An iPhone and a Watch both count the same walk. Like the Health app, take the Watch first, then add only the
 * steps other devices counted while it had nothing.
 */
export function steps(rows: { start: number; end: number; value: number; source: string }[]): Map<string, number> {
  const total = new Map<string, number>();
  for (const r of rows) total.set(r.source, (total.get(r.source) ?? 0) + r.value);
  const watch = (s: string) => (/watch/i.test(s) ? 1 : 0);
  const order = [...total.keys()].sort((a, b) => watch(b) - watch(a) || total.get(b)! - total.get(a)!);
  const days = new Map<string, number>();
  let covered: Span[] = [];
  for (const source of order) {
    const mine = rows.filter((r) => r.source === source);
    for (const r of mine) {
      const length = r.end - r.start;
      let taken = 0;
      for (const [a, b] of covered) {
        if (a > r.end) break;
        taken += length ? Math.max(0, Math.min(b, r.end) - Math.max(a, r.start)) : a <= r.start && r.start <= b ? 1 : 0;
      }
      const left = length ? 1 - Math.min(1, taken / length) : taken ? 0 : 1;
      days.set(dayOf(r.start), (days.get(dayOf(r.start)) ?? 0) + r.value * left);
    }
    covered = merge([...covered, ...mine.map((r): Span => [r.start, r.end])]);
  }
  return days;
}

/** Each night's main sleep, on the day it ended. Overlapping trackers count once, and naps are left out. */
export function nights(rows: { start: number; end: number; stage: string }[]): Map<string, number> {
  const asleep = merge(rows.filter((r) => /core|deep|rem|asleep|unspecified/i.test(r.stage) && r.end > r.start).map((r): Span => [r.start, r.end]));
  const out = new Map<string, number>();
  for (const [from, to] of merge(asleep.map(([a, b]): Span => [a, b]), 120 * MIN)) {
    const mins = Math.round(asleep.filter(([a, b]) => a >= from && b <= to).reduce((n, [a, b]) => n + b - a, 0) / MIN);
    const day = dayOf(to);
    out.set(day, Math.max(out.get(day) ?? 0, mins));
  }
  return out;
}

type Point = Record<string, unknown>;
/** What Health Auto Export and Marrow send: { data: { metrics: [{ name, units, data: [...] }] } } */
export function appMetrics(body: Record<string, unknown>): { name: string; units: string; data: Point[] }[] | null {
  const metrics = (body.data as { metrics?: unknown } | null | undefined)?.metrics;
  if (!Array.isArray(metrics)) return null;
  return metrics.filter((m) => m && typeof m === "object" && Array.isArray(m.data)).map((m) => ({
    name: String(m.name ?? ""), units: String(m.units ?? ""), data: m.data.filter((p: unknown) => p && typeof p === "object"),
  }));
}
function fromApp(metrics: NonNullable<ReturnType<typeof appMetrics>>) {
  if (metrics.reduce((n, m) => n + m.data.length, 0) > MAX_ROWS) throw new AppleInputError("That is too much data at once. Choose fewer days, or group it by day.");
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? amount(v) : null);
  const points = (name: RegExp) => metrics.filter((m) => name.test(m.name)).flatMap((m) => m.data.flatMap((p) => {
    const t = wallClock(text(p.date)), v = num(p.qty);
    return t == null || v == null ? [] : [{ day: dayOf(t), v }];
  }));
  const byDay = (list: { day: string; v: number }[]) => {
    const out = new Map<string, number[]>();
    for (const { day, v } of list) out.set(day, [...(out.get(day) ?? []), v]);
    return out;
  };
  const mean = (m: Map<string, number[]>) => new Map([...m].map(([d, v]) => [d, v.reduce((a, b) => a + b, 0) / v.length]));

  const sleepDays = new Map<string, number>(), segments: { start: number; end: number; stage: string }[] = [];
  for (const m of metrics.filter((x) => x.name === "sleep_analysis")) {
    const toMinutes = /^min/i.test(m.units) ? 1 : 60;
    for (const p of m.data) {
      const start = wallClock(text(p.startDate ?? p.start)), end = wallClock(text(p.endDate ?? p.end));
      if (typeof p.value === "string" && start != null && end != null) { segments.push({ start, end, stage: p.value }); continue; }
      const stages = ["asleep", "core", "deep", "rem"].map((k) => num(p[k]) ?? 0).reduce((a, b) => a + b, 0);
      const total = num(p.totalSleep) || stages;
      const woke = wallClock(text(p.sleepEnd)) ?? wallClock(text(p.date));
      if (total && woke != null) sleepDays.set(dayOf(woke), Math.max(sleepDays.get(dayOf(woke)) ?? 0, total * toMinutes));
    }
  }
  for (const [d, v] of nights(segments)) sleepDays.set(d, Math.max(sleepDays.get(d) ?? 0, v));
  return {
    steps: new Map([...byDay(points(/^step_count$/))].map(([d, v]) => [d, v.reduce((a, b) => a + b, 0)])),
    sleep: sleepDays, hrv: mean(byDay(points(/^heart_rate_variability/))), rhr: mean(byDay(points(/^resting_heart_rate/))),
  };
}

/** Health Auto Export sends these from an automation of their own: { data: { workouts: [{ name, start, end, duration }] } } */
export function appWorkouts(body: Record<string, unknown>): Workout[] | null {
  const list = (body.data as { workouts?: unknown } | null | undefined)?.workouts;
  if (!Array.isArray(list)) return null;
  if (list.length > MAX_ROWS) throw new AppleInputError("That is too much data at once. Choose fewer days.");
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return list.flatMap((w) => {
    const start = wallClock(text(w?.start)), end = wallClock(text(w?.end));
    return start == null || end == null ? [] : [{ kind: text(w.name), day: dayOf(start), start, end, seconds: typeof w.duration === "number" ? w.duration : null }];
  });
}

export function mapApple(body: Record<string, unknown>, earliest: string, latest: string): DayRow[] {
  const rows = new Map<string, DayRow>();
  const put = (field: "steps" | "workout_minutes" | "long_workouts" | "sleep_minutes" | "hrv" | "rhr", days: Map<string, number>, min: number, max: number) => {
    for (const [day, v] of days) {
      if (day < earliest || day > latest || v < min || v > max) continue;
      const row = rows.get(day) ?? { day };
      row[field] = field === "hrv" || field === "rhr" ? Math.round(v * 10) / 10 : Math.round(v);
      rows.set(day, row);
    }
  };
  const number = (name: string, s: string) => {
    const v = amount(s);
    if (v == null) throw new AppleInputError(`Couldn't read the ${name} number "${s.slice(0, 40)}". Use the Value of each sample.`);
    return v;
  };
  const average = (name: string) => {
    const days = new Map<string, number[]>();
    for (const [start, value] of columns(name, body, ["start", "value"])) {
      const day = dayOf(when(name, start!));
      days.set(day, [...(days.get(day) ?? []), number(name, value!)]);
    }
    return new Map([...days].map(([d, v]) => [d, v.reduce((a, b) => a + b, 0) / v.length]));
  };
  const metrics = appMetrics(body), workouts = appWorkouts(body);
  if (metrics || workouts) {
    const app = fromApp(metrics ?? []);
    if (workouts) {
      const minutes = workoutMinutes(workouts), long = tooLong(workouts);
      const days = [...new Set([...minutes.keys(), ...long.keys()])];
      put("workout_minutes", new Map(days.map((d) => [d, minutes.get(d) ?? 0])), 0, 1440);
      put("long_workouts", new Map(days.map((d) => [d, long.get(d) ?? 0])), 0, 100);
    }
    put("steps", app.steps, 1, 200_000);
    put("sleep_minutes", app.sleep, 1, 1440);
    put("hrv", app.hrv, 1, 400);
    put("rhr", app.rhr, 20, 220);
    return [...rows.values()];
  }
  put("steps", steps(columns("steps", body, ["start", "end", "value", "source"]).map(([a, b, v, s]) => ({
    start: when("steps", a!, true), end: when("steps", b!, true), value: number("steps", v!), source: s!,
  }))), 1, 200_000);
  put("sleep_minutes", nights(columns("sleep", body, ["start", "end", "value"]).map(([a, b, s]) => ({
    start: when("sleep", a!, true), end: when("sleep", b!, true), stage: s!,
  }))), 1, 1440);
  put("hrv", average("hrv"), 1, 400);
  put("rhr", average("rhr"), 20, 220);
  return [...rows.values()];
}
