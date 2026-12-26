import Link from "next/link";
import { Face } from "@/components/glyph.tsx";
import { Login } from "@/components/login.tsx";
import { Refresh } from "@/components/refresh.tsx";
import { StepsChart } from "@/components/steps-chart.tsx";
import { WeekDial } from "@/components/week-dial.tsx";
import { loadPeople } from "@/lib/data.ts";
import { isDemo } from "@/lib/env.ts";
import { samplePeople } from "@/lib/sample.ts";
import { emailLoginReady } from "@/lib/login.ts";
import { sendsWorkouts, vital, weekly, type Person, type Race, type RaceRow } from "@/lib/score.ts";
import { currentMember, loginEmail } from "@/lib/session.ts";

export const dynamic = "force-dynamic";


const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hours = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
const length = (m: number) => (m < 60 ? `${m}m` : hours(m));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (n: string[]) => (n.length < 3 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`);
const date = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

type Colours = Map<string, number>;

function Standings({ race, colour, unit, finished }: { race: Race; colour: Colours; unit: "day" | "night"; finished: number }) {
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
        <li key={r.id} data-person={colour.get(r.id)}>
          <span className="who">{r.rank != null && <b>{r.rank}</b>}{r.name} <small>{sub(r)}</small></span>
          {r.score != null && <strong>{show(r.score)}</strong>}
          <span className="track" aria-hidden="true"><i style={{ width: `${((r.score ?? 0) / max) * 100}%` }}><Face n={colour.get(r.id)!} /></i></span>
          {r.tooLong > 0 && <small className="skipped">{r.tooLong === 1 ? "One workout looks too long, so it isn’t counted" : `${r.tooLong} workouts look too long, so they aren’t counted`}</small>}
        </li>
      ))}
    </ol>
  );
}

function Daily({ race, people, days, finished, colour }: { race: Race; people: Person[]; days: string[]; finished: string[]; colour: Colours }) {
  const field = ({ steps: "steps", workouts: "workout_minutes", sleep: "sleep_minutes" } as const)[race.metric], sleep = race.metric === "sleep";
  const show = (v: number) => (race.metric === "workouts" ? (v ? length(v).replace("h ", ":").replace(/(:\d\d)m/, "$1") : "·") : sleep ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}` : `${(v / 1000).toFixed(1)}k`);
  return (
    <details>
      <summary>{sleep ? "Every night" : "Every day"}</summary>
      <table className="daily">
        <thead><tr><th scope="col"><span className="sr">Name</span></th>{DAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {people.filter((p) => p.provider && p.share[race.metric]).map((p) => (
            <tr key={p.id} data-person={colour.get(p.id)}>
              <th scope="row">{p.name}</th>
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

const SPAN = 25; // the line runs from 25% below usual to 25% above
function Reading({ p, metric, unit, label, n }: { p: Person; metric: "hrv" | "rhr"; unit: string; label: string; n: number }) {
  const v = p.share[metric] ? vital(p, metric) : null;
  const says = !p.share[metric] ? "Not shared" : !v ? "No reading" : v.change == null ? "Still learning their usual"
    : v.change === 0 ? "Same as usual" : `${Math.abs(v.change)}% ${v.change > 0 ? "above" : "below"} usual`;
  const x = v?.change == null ? null : 50 + (Math.max(-SPAN, Math.min(SPAN, v.change)) / SPAN) * 46;
  return (
    <li>
      <span>{label}</span>
      {v && <strong>{v.value}<small> {unit}</small></strong>}
      {x != null && <span className="usual" aria-hidden="true"><i style={{ left: `${x}%` }}><Face n={n} /></i></span>}
      <small className="says">{says}{v?.night === "week" && ", averaged over 7 days"}{v?.night === "previous" && ", from the night before"}</small>
    </li>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const demo = isDemo();
  const me = demo ? null : await currentMember();
  if (!demo && !me) {
    if (emailLoginReady()) return <Login email={await loginEmail()} message={(await searchParams).m} />;
    return <><h1>Family leaderboard</h1><p>Open your invite link to get in. If you have lost it, ask whoever set this up for a new one.</p></>;
  }
  const { people, oldestSync } = demo ? { people: samplePeople(), oldestSync: null } : await loadPeople();
  const w = weekly(people);
  const colour: Colours = new Map(people.map((p, i) => [p.id, i % 6]));
  const lead = w.overall.filter((r) => r.rank === 1 && r.points > 0).map((r) => r.name);
  const left = 7 - w.finished.length;
  const connected = people.filter((p) => p.provider);
  const mine = people.find((p) => p.id === me?.id);
  const top = w.overall.filter((r) => r.rank === 1 && r.points > 0);
  return (
    <>
      {demo && <p className="banner">Sample people and numbers. Nothing is connected yet.</p>}
      {mine?.provider && mine.provider !== "garmin" && !sendsWorkouts(mine) && <p className="banner">Workouts count now, but yours aren’t coming through. <Link href="/settings">Add them in settings</Link></p>}
      <header className="hero">
        <WeekDial days={w.days} labels={DAYS} finished={w.finished} today={w.today} races={[w.steps, w.workouts, w.sleep]} colour={colour}
          names={new Map(people.map((p) => [p.id, p.name]))} leaders={top.map((r) => r.id)} points={top[0]?.points ?? 0} />
        <div>
          <h1>{!lead.length ? "It’s all to play for" : lead.length === 1 ? `${lead[0]} leads` : `${names(lead)} are level`}</h1>
          <p>{date(w.days[0]!)} to {date(w.days[6]!)}, {left === 1 ? "last day" : `${left} days to go`}.{w.lastWeek && ` ${names(w.lastWeek.names)} won last week with ${count(w.lastWeek.points, "point")}${w.lastWeek.names.length > 1 ? " each" : ""}.`}</p>
          <p className="note">The rings are steps, workouts and sleep, from the outside in. Win a day and that slice is yours, plus a point. Slices fill once the day is over for everyone.</p>
        </div>
      </header>
      <ol className="table">
        {w.overall.map((r) => (
          <li key={r.id} className={r.rank === 1 && r.points > 0 ? "first" : ""}>
            <Face n={colour.get(r.id)!} />
            <span className="who">{r.name}<small>{r.provider ? `Steps ${r.steps}, workouts ${r.workouts}, sleep ${r.sleep}` : "Not connected"}</small></span>
            <span className="pts">{r.points}</span>
          </li>
        ))}
      </ol>
      <div className="boards">
        <section className="wide">
          <h2>Steps</h2>
          <p className="note">Daily average this week, finished days only</p>
          <div className="split">
            <Standings race={w.steps} colour={colour} unit="day" finished={w.finished.length} />
            {w.stepLines.length > 0 && <StepsChart days={DAYS} open={w.finished.length} lines={w.stepLines.map((l) => ({ ...l, colour: colour.get(l.id)! }))} />}
          </div>
          <Daily race={w.steps} people={people} days={w.days} finished={w.finished} colour={colour} />
        </section>
        <section>
          <h2>Workouts</h2>
          <p className="note">Total this week, today included. Walks count as steps instead.</p>
          <Standings race={w.workouts} colour={colour} unit="day" finished={w.finished.length} />
          <Daily race={w.workouts} people={people} days={w.days} finished={w.finished} colour={colour} />
        </section>
        <section>
          <h2>Sleep</h2>
          <p className="note">Nightly average this week, naps left out</p>
          <Standings race={w.sleep} colour={colour} unit="night" finished={w.finished.length} />
          <Daily race={w.sleep} people={people} days={w.days} finished={w.finished} colour={colour} />
        </section>
        <section className="wide">
          <h2>Last night</h2>
          <p className="note">Not a contest. The middle of each line is that person’s own 30-day usual.{connected.some((p) => p.provider === "apple" && p.share.hrv) && " Apple measures HRV with a different formula, so those numbers can’t be set beside anyone else’s."}</p>
          <ul className="vitals">
            {connected.map((p) => (
              <li key={p.id} data-person={colour.get(p.id)}>
                <h3>{p.name}</h3>
                <ul><Reading p={p} metric="hrv" unit="ms" label="HRV" n={colour.get(p.id)!} /><Reading p={p} metric="rhr" unit="bpm" label="Resting heart rate" n={colour.get(p.id)!} /></ul>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <footer>
        {!demo && <Refresh updatedAt={oldestSync?.toISOString() ?? null} />}
        {!demo && <Link href="/settings">Your device and sharing</Link>}
      </footer>
    </>
  );
}
