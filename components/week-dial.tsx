import type { Look } from "@/lib/looks.ts";
import { GONE, type Race } from "@/lib/score.ts";
import { Glyph } from "./glyph.tsx";

const C = 170, SLICE = 360 / 7, GAP = 2.6;
const at = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
};
const arc = (r: number, from: number, to: number) => `M${at(r, from)}A${r} ${r} 0 0 1 ${at(r, to)}`;

/** The week as a clock face. Steps, workouts and sleep from the outside in, and each slice belongs to whoever won that day. */
export function WeekDial({ days, labels, finished, today, races, look, names, leaders, points }: {
  days: string[]; labels: string[]; finished: string[]; today: string; races: Race[];
  look: Map<string, Look>; names: Map<string, string>; leaders: string[]; points: number;
}) {
  const said = finished.map((d) => {
    const who = (r: Race) => r.winners[d]?.map((id) => names.get(id) ?? GONE).join(" and ") ?? "nobody";
    return `${labels[days.indexOf(d)]}: ${races.map((r) => `${who(r)} won ${r.metric}`).join(", ")}`;
  }).join(". ");
  return (
    <div className="dial">
      <svg viewBox="-16 -8 372 356" role="img" aria-label={said || "No finished days yet this week"}>
        {races.map((race, ring) => ({ race, r: 136 - ring * 25 })).map(({ race, r }) => days.map((d, i) => {
          const from = i * SLICE - SLICE / 2 + GAP / 2, width = SLICE - GAP;
          const won = race.winners[d] ?? [];
          return (
            <g key={`${race.metric}${d}`}>
              <path className={d === today ? "slot now" : finished.includes(d) ? "slot past" : "slot"} d={arc(r, from, from + width)} />
              {won.map((id, k) => ( // a tie shares the slice
                <path key={id} className="won" data-person={look.get(id)?.colour} pathLength={1} style={{ animationDelay: `${i * 70}ms` }}
                  d={arc(r, from + (width * k) / won.length, from + (width * (k + 1)) / won.length)} />
              ))}
            </g>
          );
        }))}
        {labels.map((l, i) => {
          const [x, y] = at(163, i * SLICE).split(" ");
          return <text key={l} x={x} y={Number(y) + 4} textAnchor="middle" className={days[i] === today ? "on" : ""}>{l}</text>;
        })}
      </svg>
      <div className="hub">
        <span className="leaders">{leaders.map((id) => <span key={id} data-person={look.get(id)?.colour}><Glyph n={look.get(id)?.shape} /></span>)}</span>
        {leaders.length > 0 && <span><b>{points}</b> {points === 1 ? "point" : "points"}</span>}
      </div>
    </div>
  );
}
