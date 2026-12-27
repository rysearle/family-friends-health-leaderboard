import { addDays, todayIn } from "./dates.ts";
import { db } from "./db.ts";
import type { Person } from "./score.ts";
import type { DayRow, Member, ProviderName } from "./types.ts";

/** `back` is how many days of numbers to read. The board needs a month of history for HRV and resting heart rate. */
export async function loadPeople(podId: string, back = 45): Promise<{ people: Person[]; oldestSync: Date | null }> {
  const members = await db()<(Member & { provider: ProviderName | null; last_synced_at: Date | null; scores_from: string | null })[]>`
    select m.*, c.provider, c.last_synced_at, pm.scores_from::text as scores_from
    from pod_members pm join members m on m.id = pm.member_id left join connections c on c.member_id = m.id
    where pm.pod_id = ${podId} order by pm.joined_at, m.created_at`;
  const days = await db()<(DayRow & { member_id: string })[]>`
    select member_id, day::text as day, steps, workout_minutes, long_workouts, sleep_minutes, hrv, rhr from daily
    where member_id in (select member_id from pod_members where pod_id = ${podId}) and day >= ${addDays(todayIn("UTC"), -back)}`;
  const synced = members.flatMap((m) => (m.last_synced_at && m.provider !== "apple" ? [m.last_synced_at] : [])).sort((a, b) => +a - +b);
  return {
    people: members.map((m) => ({
      id: m.id, name: m.name, shape: m.shape, colour: m.colour, provider: m.provider, today: todayIn(m.timezone), from: m.scores_from,
      share: { steps: m.share_steps, workouts: m.share_steps, // one switch covers both
        sleep: m.share_sleep, hrv: m.share_hrv, rhr: m.share_rhr },
      days: days.filter((d) => d.member_id === m.id),
    })),
    oldestSync: synced[0] ?? null,
  };
}
