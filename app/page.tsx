import Link from "next/link";
import { Refresh } from "@/components/refresh.tsx";
import { StepsChart } from "@/components/steps-chart.tsx";
import { loadPeople } from "@/lib/data.ts";
import { isDemo } from "@/lib/env.ts";
import { samplePeople } from "@/lib/sample.ts";
import { vital, weekly, type Person, type Race, type RaceRow } from "@/lib/score.ts";
import { currentMember } from "@/lib/session.ts";

export const dynamic = "force-dynamic";


const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hours = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (n: string[]) => (n.length < 3 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`);
const date = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

type Colours = Map<string, number>;

function Standings({ race, colour, unit, finished }: { race: Race; colour: Colours; unit: "day" | "night"; finished: number }) {
  const show = (n: number) => (race.metric === "steps" ? n.toLocaleString("en") : hours(n));
  const max = Math.max(1, ...race.rows.map((r) => r.average ?? 0));
  const sub = (r: RaceRow) => {
    if (r.rank != null) return `${count(r.wins, unit)} won`;
    if (r.counted) return `only ${r.counted} of ${count(finished, unit)}`;
    return finished ? `no full ${unit}s yet` : "";
  };
  return (
    <ol className="rows">
      {race.rows.map((r) => (
        <li key={r.id} data-person={colour.get(r.id)}>
          <span className="who"><b className="rank">{r.rank ?? "–"}</b>{r.name}</span>
          <span className="val"><small>{sub(r)}</small>{r.average != null && <strong>{show(r.average)}</strong>}</span>
          <span className="bar" aria-hidden="true"><i style={{ width: `${((r.average ?? 0) / max) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
}

function Daily({ race, lines, days, finished, colour }: { race: Race; lines: { id: string; name: string; values: (number | null)[] }[]; days: string[]; finished: string[]; colour: Colours }) {
  return (
    <table className="daily">
      <caption>Who won each day</caption>
      <thead><tr><th scope="col"><span className="sr">Name</span></th>{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.id} data-person={colour.get(l.id)}>
            <th scope="row">{l.name}</th>
            {l.values.map((v, i) => {
              const won = race.winners[days[i]!]?.includes(l.id);
              return <td key={i} className={won ? "won" : finished.includes(days[i]!) ? "" : "open"}>{v == null ? "·" : `${(v / 1000).toFixed(1)}k`}{won && <span className="sr"> won</span>}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Reading({ p, metric, unit }: { p: Person; metric: "hrv" | "rhr"; unit: string }) {
  if (!p.share[metric]) return <td><small>Not shared</small></td>;
  const v = vital(p, metric);
  if (!v) return <td><small>No reading</small></td>;
  const change = v.change == null ? "learning their usual" : v.change === 0 ? "same as usual" : `${v.change > 0 ? "↑" : "↓"} ${Math.abs(v.change)}% vs usual`;
  return <td><strong>{v.value}</strong> {unit}<small>{change}</small>{v.night === "previous" && <small>from the night before</small>}</td>;
}

export default async function Page() {
  const demo = isDemo();
  if (!demo && !(await currentMember())) {
    return <><h1>Family leaderboard</h1><p>Open your invite link to get in. If you have lost it, ask whoever set this up for a new one.</p></>;
  }
  const { people, oldestSync } = demo ? { people: samplePeople(), oldestSync: null } : await loadPeople();
  const w = weekly(people);
  const colour: Colours = new Map(people.map((p, i) => [p.id, i % 6]));
  const lead = w.overall.filter((r) => r.rank === 1 && r.points > 0).map((r) => r.name);
  const left = 7 - w.finished.length;
  const connected = people.filter((p) => p.provider);
  return (
    <>
      {demo && <p className="banner">Sample people and numbers. Nothing is connected yet.</p>}
      <header>
        <p className="note">{date(w.days[0]!)} to {date(w.days[6]!)}, {left === 1 ? "last day" : `${left} days to go`}</p>
        <h1>{!lead.length ? "It’s all to play for" : lead.length === 1 ? `${lead[0]} leads` : `${names(lead)} are level`}</h1>
        {w.lastWeek && <p>{names(w.lastWeek.names)} won last week with {count(w.lastWeek.points, "point")}{w.lastWeek.names.length > 1 && " each"}.</p>}
      </header>
      <ol className="table">
        {w.overall.map((r) => (
          <li key={r.id} data-person={colour.get(r.id)}>
            <b className="rank">{lead.length ? r.rank : "–"}</b>
            <span className="who">{r.name}<small>{r.provider ? `Won ${r.steps} on steps, ${r.sleep} on sleep` : "Not connected"}</small></span>
            <span className="pts">{r.points}<small> {r.points === 1 ? "pt" : "pts"}</small></span>
          </li>
        ))}
      </ol>
      <p className="note rule">Most steps in a day wins a point. So does the longest sleep. Each day’s points land once it’s over for everyone.</p>
      <div className="boards">
        <section className="wide">
          <h2>Steps</h2>
          <p className="note">Daily average this week, finished days only</p>
          <div className="split">
            <Standings race={w.steps} colour={colour} unit="day" finished={w.finished.length} />
            {w.stepLines.length > 0 && <div>
              <StepsChart days={DAYS} open={w.finished.length} lines={w.stepLines.map((l) => ({ ...l, colour: colour.get(l.id)! }))} />
              <Daily race={w.steps} lines={w.stepLines} days={w.days} finished={w.finished} colour={colour} />
            </div>}
          </div>
        </section>
        <section>
          <h2>Sleep</h2>
          <p className="note">Nightly average this week, naps left out</p>
          <Standings race={w.sleep} colour={colour} unit="night" finished={w.finished.length} />
        </section>
        <section>
          <h2>Last night</h2>
          <p className="note">Not a contest. Each number is only compared with that person’s own last 30 days.</p>
          <table className="vitals">
            <thead><tr><th scope="col"><span className="sr">Name</span></th><th scope="col">HRV</th><th scope="col">Resting heart rate</th></tr></thead>
            <tbody>{connected.map((p) => (
              <tr key={p.id} data-person={colour.get(p.id)}><th scope="row"><i />{p.name}</th><Reading p={p} metric="hrv" unit="ms" /><Reading p={p} metric="rhr" unit="bpm" /></tr>
            ))}</tbody>
          </table>
        </section>
      </div>
      <footer>
        {!demo && <Refresh updatedAt={oldestSync?.toISOString() ?? null} />}
        {!demo && <Link href="/settings">Your device and sharing</Link>}
      </footer>
    </>
  );
}
