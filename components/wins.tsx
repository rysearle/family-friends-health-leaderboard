import { winnersKey, type Cheer as Sent } from "@/lib/cheers.ts";
import { names } from "@/lib/format.ts";
import type { Look } from "@/lib/looks.ts";
import { GONE, type DayWin, type Person } from "@/lib/score.ts";
import { Cheer } from "./cheer.tsx";
import { Face } from "./glyph.tsx";

export const weekday = (day: string) => new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** Who won what, with a row of reactions under each. `cheers` is null when they can't be saved yet. */
export function Wins({ pod, wins, people, look, cheers, me, days }: { pod: string; wins: DayWin[]; people: Person[]; look: Map<string, Look>; cheers: Sent[] | null; me: string | null; days?: boolean }) {
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? GONE;
  return (
    <ul className="wins">
      {wins.map((w) => {
        const got = cheers?.filter((c) => c.day === w.day && c.metric === w.metric && c.winners === winnersKey(w.ids)) ?? [];
        const others: Record<string, string[]> = {};
        for (const c of got) if (c.member_id !== me) (others[c.emoji] ??= []).push(name(c.member_id));
        const title = `${names(w.ids.map(name))} won ${w.metric}`;
        return (
          <li key={w.day + w.metric}>
            <span className="faces">{w.ids.map((id) => <Face key={id} {...look.get(id)} />)}</span>
            <span className="who">{title}{days && <small>{weekday(w.day)}</small>}</span>
            {cheers && <Cheer pod={pod} day={w.day} metric={w.metric} title={title} others={others} mine={got.filter((c) => c.member_id === me).map((c) => c.emoji)} own={!!me && w.ids.includes(me)} />}
          </li>
        );
      })}
    </ul>
  );
}
