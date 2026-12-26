import { loadPeople } from "./data.ts";
import { db } from "./db.ts";
import { CHEERS } from "./messages.ts";
import { dayWins, HISTORY_WEEKS, type RaceMetric } from "./score.ts";
import { savedWeeks } from "./weeks.ts";

/** `winners` is who had won when it was sent, so a cheer never moves to someone else if a late upload changes the day. */
export type Cheer = { member_id: string; day: string; metric: RaceMetric; emoji: string; winners: string };
export const winnersKey = (ids: string[]) => [...ids].sort().join(",");

/** Null until the table is made, and the buttons stay hidden. */
export async function loadCheers(from: string, to: string): Promise<Cheer[] | null> {
  try {
    return [...await db()<Cheer[]>`select member_id, day::text as day, metric, emoji, winners from cheers where day between ${from} and ${to} order by sent_at`];
  } catch (e) {
    if ((e as { code?: string }).code === "42P01") return null;
    throw e;
  }
}

/** Checks the win is real and isn't their own. */
export async function setCheer(memberId: string, day: string, metric: string, emoji: string, on: boolean): Promise<boolean> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || !CHEERS.some(([e]) => e === emoji)) return false;
  const win = dayWins((await loadPeople(HISTORY_WEEKS * 7 + 14)).people, await savedWeeks(), [day]).find((w) => w.metric === metric);
  if (!win || win.ids.includes(memberId)) return false;
  if (on) await db()`insert into cheers (member_id, day, metric, emoji, winners) values (${memberId}, ${day}, ${metric}, ${emoji}, ${winnersKey(win.ids)})
    on conflict (member_id, day, metric, emoji) do update set winners = excluded.winners`;
  else await db()`delete from cheers where member_id = ${memberId} and day = ${day} and metric = ${metric} and emoji = ${emoji}`;
  return true;
}
