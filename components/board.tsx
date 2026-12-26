import Link from "next/link";
import { count, hours, length } from "@/lib/format.ts";
import type { Look } from "@/lib/looks.ts";
import { GONE, type pastWeeks, type Person, type Race, type RaceRow } from "@/lib/score.ts";
import { Face } from "./glyph.tsx";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Looks = Map<string, Look>;
export const Name = ({ id, children }: { id: string; children: React.ReactNode }) => <Link className="name" href={`/person/${id}`}>{children}</Link>;

export function Standings({ race, look, unit, finished }: { race: Race; look: Looks; unit: "day" | "night"; finished: number }) {
  const workouts = race.metric === "workouts";
  const show = (n: number) => (race.metric === "steps" ? n.toLocaleString("en") : workouts ? length(n) : hours(n));
  const max = Math.max(1, ...race.rows.map((r) => r.score ?? 0));
  const sub = (r: RaceRow) => {
    if (r.rank != null) return `${count(r.wins, unit)} won`;
    if (workouts) return r.counted ? "No workouts yet" : "Not sending workouts";
    if (r.counted) return `Not ranked, only ${r.counted} of ${count(finished, unit)}`;
    return finished ? `No full ${unit}s yet` : "Starts after today";
  };
  return (
    <ol className="tracks">
      {race.rows.map((r) => (
        <li key={r.id} data-person={look.get(r.id)!.colour}>
          <span className="who">{r.rank != null && <b>{r.rank}</b>}<Name id={r.id}>{r.name}</Name> <small>{sub(r)}</small></span>
          {r.score != null && <strong>{show(r.score)}</strong>}
          <span className="track" aria-hidden="true"><i style={{ width: `${((r.score ?? 0) / max) * 100}%` }}><Face {...look.get(r.id)!} /></i></span>
          {r.tooLong > 0 && <small className="skipped">{r.tooLong === 1 ? "One workout looks too long, so it isn’t counted" : `${r.tooLong} workouts look too long, so they aren’t counted`}</small>}
        </li>
      ))}
    </ol>
  );
}

export function Daily({ race, people, days, finished, look }: { race: Race; people: Person[]; days: string[]; finished: string[]; look: Looks }) {
  const field = ({ steps: "steps", workouts: "workout_minutes", sleep: "sleep_minutes" } as const)[race.metric], sleep = race.metric === "sleep";
  const show = (v: number) => (race.metric === "workouts" ? (v ? length(v).replace("h ", ":").replace(/(:\d\d)m/, "$1") : "·") : sleep ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}` : `${(v / 1000).toFixed(1)}k`);
  return (
    <details>
      <summary>{sleep ? "Every night" : "Every day"}</summary>
      <table className="daily">
        <thead><tr><th scope="col"><span className="sr">Name</span></th>{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {people.filter((p) => p.provider && p.share[race.metric]).map((p) => (
            <tr key={p.id} data-person={look.get(p.id)!.colour}>
              <th scope="row"><Name id={p.id}>{p.name}</Name></th>
              {days.map((d) => {
                const row = p.days.find((x) => x.day === d), v = d <= p.today ? row?.[field] : null;
                const won = race.winners[d]?.includes(p.id);
                return <td key={d} className={won ? "won" : finished.includes(d) ? "" : "open"}>{v == null ? "·" : show(Number(v))}{won && <span className="sr"> won</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Everyone's points for a week, best first. `workouts` is false for weeks from before they counted. */
export function Points({ rows, look, workouts = true }: { workouts?: boolean; rows: ReturnType<typeof pastWeeks>[number]["overall"]; look: Looks }) {
  return (
    <ol className="table">
      {rows.map((r) => (
        <li key={r.id} className={r.rank === 1 && r.points > 0 ? "first" : ""}>
          <Face {...look.get(r.id)} />
          <span className="who">{r.name === GONE ? GONE : <Name id={r.id}>{r.name}</Name>}<small>{r.provider || r.points > 0 ? `Steps ${r.steps}, ${workouts ? `workouts ${r.workouts}, ` : ""}sleep ${r.sleep}` : "Not connected"}</small></span>
          <span className="pts">{r.points}</span>
        </li>
      ))}
    </ol>
  );
}
