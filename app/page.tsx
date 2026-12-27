import Link from "next/link";
import { DAYS, Daily, Name, Points, Standings } from "@/components/board.tsx";
import { Face } from "@/components/glyph.tsx";
import { HomeScreen } from "@/components/home-screen.tsx";
import { Login } from "@/components/login.tsx";
import { NoPod, PodMenu } from "@/components/pod-menu.tsx";
import { Refresh } from "@/components/refresh.tsx";
import { StepsChart } from "@/components/steps-chart.tsx";
import { WeekDial } from "@/components/week-dial.tsx";
import { Wins, weekday } from "@/components/wins.tsx";
import { loadCheers } from "@/lib/cheers.ts";
import { addDays } from "@/lib/dates.ts";
import { count, date, names } from "@/lib/format.ts";
import { looks, type Look } from "@/lib/looks.ts";
import { boardOf, here } from "@/lib/here.ts";
import { sampleCheers } from "@/lib/sample.ts";
import { emailLoginReady } from "@/lib/login.ts";
import { dayWins, sendsWorkouts, vital, weekly, type Person } from "@/lib/score.ts";
import { loginEmail } from "@/lib/session.ts";

export const dynamic = "force-dynamic";

const SPAN = 25; // the line runs from 25% below usual to 25% above
function Reading({ p, metric, unit, label, look }: { p: Person; metric: "hrv" | "rhr"; unit: string; label: string; look: Look }) {
  const v = p.share[metric] ? vital(p, metric) : null;
  const says = !p.share[metric] ? "Not shared" : !v ? "No reading" : v.change == null ? "Still learning their usual"
    : v.change === 0 ? "Same as usual" : `${Math.abs(v.change)}% ${v.change > 0 ? "above" : "below"} usual`;
  const x = v?.change == null ? null : 50 + (Math.max(-SPAN, Math.min(SPAN, v.change)) / SPAN) * 46;
  return (
    <li>
      <span>{label}</span>
      {v && <strong>{v.value}<small> {unit}</small></strong>}
      {x != null && <span className="usual" aria-hidden="true"><i style={{ left: `${x}%` }}><Face {...look} /></i></span>}
      <small className="says">{says}{v?.night === "week" && ", averaged over 7 days"}{v?.night === "previous" && ", from the night before"}</small>
    </li>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const at = await here();
  if (!at) {
    const to = await loginEmail();
    return <Login ready={emailLoginReady()} email={to && !to.invite ? to.email : null} message={(await searchParams).m} />;
  }
  const { demo, me, pod } = at;
  if (!pod) return <NoPod />;
  const { people, oldestSync, saved } = await boardOf(at, pod);
  const w = weekly(people, saved);
  const latest = addDays(w.today, -1), earlier = w.finished.filter((d) => d !== latest).reverse();
  const wins = dayWins(people, saved, [latest]), before = dayWins(people, saved, earlier);
  const cheers = demo ? sampleCheers(wins) : await loadCheers(pod.id, earlier.at(-1) ?? latest, latest);
  const look = looks(people);
  const lead = w.overall.filter((r) => r.rank === 1 && r.points > 0).map((r) => r.name);
  const left = 7 - w.finished.length;
  const connected = people.filter((p) => p.provider);
  const mine = people.find((p) => p.id === me?.id);
  const top = w.overall.filter((r) => r.rank === 1 && r.points > 0);
  return (
    <>
      <PodMenu pods={at.pods} pod={pod} />
      {demo && <p className="banner">Sample people and numbers. Nothing is connected yet.</p>}
      {mine && !mine.provider && <p className="banner">You’re in, but not in the running yet. <Link href="/settings">Connect your device</Link></p>}
      {mine?.provider && mine.provider !== "garmin" && !sendsWorkouts(mine) && <p className="banner">Workouts count now, but yours aren’t coming through. <Link href="/settings">Add them in settings</Link></p>}
      {people.length < 2 && <p className="banner">It’s just you so far, and a day needs two people to have a winner. <Link href="/pod">Invite people</Link></p>}
      <HomeScreen />
      <header className="hero">
        <WeekDial days={w.days} labels={DAYS} finished={w.finished} today={w.today} races={[w.steps, w.workouts, w.sleep]} look={look}
          names={new Map(people.map((p) => [p.id, p.name]))} leaders={top.map((r) => r.id)} points={top[0]?.points ?? 0} />
        <div>
          <h1>{!lead.length ? "It’s all to play for" : lead.length === 1 ? `${lead[0]} leads` : `${names(lead)} are level`}</h1>
          <p>{date(w.days[0]!)} to {date(w.days[6]!)}, {left === 1 ? "last day" : `${left} days to go`}.{w.lastWeek && <> <Link href={`/week/${w.lastWeek.from}`}>{names(w.lastWeek.names)} won last week</Link> with {count(w.lastWeek.points, "point")}{w.lastWeek.names.length > 1 && " each"}.</>}</p>
          <p className="note">The rings are steps, workouts and sleep, from the outside in. Win a day and that slice is yours, plus a point. Slices fill once the day is over for everyone.</p>
        </div>
      </header>
      <Points rows={w.overall} look={look} />
      {wins.length > 0 && (
        <section>
          <h2>{weekday(latest)}’s wins</h2>
          <Wins pod={pod.id} {...{ wins, people, look, cheers }} me={me?.id ?? null} />
          {before.length > 0 && <details><summary>Earlier this week</summary><Wins pod={pod.id} wins={before} {...{ people, look, cheers }} me={me?.id ?? null} days /></details>}
        </section>
      )}
      <div className="boards">
        <section className="wide">
          <h2>Steps</h2>
          <p className="note">Daily average this week, finished days only</p>
          <div className="split">
            <Standings race={w.steps} look={look} unit="day" finished={w.finished.length} />
            {w.stepLines.length > 0 && <StepsChart days={DAYS} open={w.finished.length} lines={w.stepLines.map((l) => ({ ...l, look: look.get(l.id)! }))} />}
          </div>
          <Daily race={w.steps} people={people} days={w.days} finished={w.finished} look={look} />
        </section>
        <section>
          <h2>Workouts</h2>
          <p className="note">Total this week, today included. Walks count as steps instead.</p>
          <Standings race={w.workouts} look={look} unit="day" finished={w.finished.length} />
          <Daily race={w.workouts} people={people} days={w.days} finished={w.finished} look={look} />
        </section>
        <section>
          <h2>Sleep</h2>
          <p className="note">Nightly average this week, naps left out</p>
          <Standings race={w.sleep} look={look} unit="night" finished={w.finished.length} />
          <Daily race={w.sleep} people={people} days={w.days} finished={w.finished} look={look} />
        </section>
        <section className="wide">
          <h2>Last night</h2>
          <p className="note">Not a contest. The middle of each line is that person’s own 30-day usual.{connected.some((p) => p.provider === "apple" && p.share.hrv) && " Apple measures HRV with a different formula, so those numbers can’t be set beside anyone else’s."}</p>
          <ul className="vitals">
            {connected.map((p) => (
              <li key={p.id} data-person={look.get(p.id)!.colour}>
                <h3><Name id={p.id}>{p.name}</Name></h3>
                <ul><Reading p={p} metric="hrv" unit="ms" label="HRV" look={look.get(p.id)!} /><Reading p={p} metric="rhr" unit="bpm" label="Resting heart rate" look={look.get(p.id)!} /></ul>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <footer>
        {!demo && <Refresh updatedAt={oldestSync?.toISOString() ?? null} />}
        <Link href="/weeks">Past weeks</Link>
        {!demo && <Link href="/settings">Your device and sharing</Link>}
      </footer>
    </>
  );
}
