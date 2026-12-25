export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function todayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function validTimezone(tz: string): boolean {
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz.length > 0; } catch { return false; }
}
/** Splits an inclusive range into pieces of at most `size` days. */
export function chunks(from: string, to: string, size: number): [string, string][] {
  const out: [string, string][] = [];
  for (let s = from; s <= to; s = addDays(s, size)) {
    const e = addDays(s, size - 1);
    out.push([s, e < to ? e : to]);
  }
  return out;
}
