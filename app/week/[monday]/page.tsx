import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DAYS, Daily, Points, Standings } from "@/components/board.tsx";
import { WeekDial } from "@/components/week-dial.tsx";
import { Wins } from "@/components/wins.tsx";
import { loadCheers } from "@/lib/cheers.ts";
import { loadPeople } from "@/lib/data.ts";
import { isDemo } from "@/lib/env.ts";
import { count, date, names } from "@/lib/format.ts";
import { looks } from "@/lib/looks.ts";
import { samplePeople } from "@/lib/sample.ts";
import { dayWins, HISTORY_WEEKS, pastWeeks } from "@/lib/score.ts";
import { currentMember } from "@/lib/session.ts";
import { savedWeeks } from "@/lib/weeks.ts";

export const dynamic = "force-dynamic";

const RACES = [["steps", "Steps", "Daily average", "day"], ["workouts", "Workouts", "Total for the week", "day"], ["sleep", "Sleep", "Nightly average, naps left out", "night"]] as const;

export default async function Week({ params }: { params: Promise<{ monday: string }> }) {
  const demo = isDemo();
  const me = demo ? null : await currentMember();
  if (!demo && !me) redirect("/");
  const { monday } = await params;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(monday) ? Date.parse(`${monday}T00:00:00Z`) : NaN;
  if (Number.isNaN(at)) notFound();
  const saved = demo ? [] : await savedWeeks();
  const recent = HISTORY_WEEKS * 7 + 14, ago = Math.ceil((Date.now() - at) / 86_400_000) + 1;
  // Older weeks only exist once saved, so nothing further back is worth reading.
  const people = demo ? samplePeople() : (await loadPeople(saved.some((s) => s.monday === monday) ? Math.max(recent, ago) : recent)).people;
  const all = pastWeeks(people, saved), i = all.findIndex((w) => w.from === monday), w = all[i];
  if (!w) notFound();
  const wins = dayWins(people, saved, w.days), cheers = demo ? [] : await loadCheers(w.from, w.to);
  const look = looks(people), older = all[i + 1], newer = all[i - 1];
  return (
    <>
      <p><Link href="/weeks">Past weeks</Link></p>
      <header className="hero">
        <WeekDial days={w.days} labels={DAYS} finished={w.finished} today="" races={w.scored} look={look}
          names={new Map(people.map((p) => [p.id, p.name]))} leaders={w.top.map((r) => r.id)} points={w.points} />
        <div>
          <h1>{names(w.top.map((t) => t.name))} won</h1>
          <p>{date(w.from)} to {date(w.to)}, with {count(w.points, "point")}{w.top.length > 1 && " each"}.</p>
          <p className="note">{w.final ? "This week is settled, so its points can’t change." : `This can still change until ${date(w.settles)}, in case someone’s device is late.`}</p>
        </div>
      </header>
      <Points rows={w.overall} look={look} workouts={w.scored.includes(w.workouts)} />
      <section><details><summary>Every win, and the reactions</summary><Wins {...{ wins, people, look, cheers }} me={me?.id ?? null} days /></details></section>
      <div className="boards">
        {RACES.filter(([k]) => w.scored.includes(w[k]) && w[k].rows.some((r) => r.score != null)).map(([k, title, note, unit]) => (
          <section key={k}>
            <h2>{title}</h2>
            <p className="note">{note}</p>
            <Standings race={{ ...w[k], rows: w[k].rows.filter((r) => r.score != null) }} look={look} unit={unit} finished={7} />
            <Daily race={w[k]} people={people.filter((p) => w[k].rows.some((r) => r.id === p.id && r.score != null))} days={w.days} finished={w.finished} look={look} />
          </section>
        ))}
      </div>
      <nav className="turn" aria-label="Other weeks">
        <span>{older && <Link href={`/week/${older.from}`}>Week before</Link>}</span>
        <span>{newer ? <Link href={`/week/${newer.from}`}>Week after</Link> : <Link href="/">This week</Link>}</span>
      </nav>
    </>
  );
}
