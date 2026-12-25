import { addDays, todayIn } from "./dates.ts";
import { db } from "./db.ts";
import type { Person } from "./score.ts";
import type { DayRow, Member, ProviderName } from "./types.ts";

export async function loadPeople(): Promise<{ people: Person[]; oldestSync: Date | null; stale: boolean }> {
  const members = await db()<(Member & { provider: ProviderName | null; last_synced_at: Date | null; last_attempt_at: Date | null })[]>`
    select m.*, c.provider, c.last_synced_at, c.last_attempt_at
    from members m left join connections c on c.member_id = m.id order by m.created_at`;
  const days = await db()<(DayRow & { member_id: string })[]>`
    select member_id, day::text as day, steps, sleep_minutes, hrv, rhr, weight_kg from daily
    where day >= ${addDays(todayIn("UTC"), -40)}`;
  const connected = members.filter((m) => m.provider);
  const synced = connected.flatMap((m) => (m.last_synced_at ? [m.last_synced_at] : [])).sort((a, b) => +a - +b);
  return {
    people: members.map((m) => ({
      id: m.id, name: m.name, provider: m.provider, today: todayIn(m.timezone),
      share: { steps: m.share_steps, sleep: m.share_sleep, hrv: m.share_hrv, rhr: m.share_rhr, weight: m.share_weight },
      days: days.filter((d) => d.member_id === m.id),
    })),
    oldestSync: synced[0] ?? null,
    stale: connected.some((m) => !m.last_attempt_at || Date.now() - +m.last_attempt_at > 3_600_000),
  };
}
