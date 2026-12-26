import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Face } from "@/components/glyph.tsx";
import { loadPeople } from "@/lib/data.ts";
import { isDemo } from "@/lib/env.ts";
import { count, date, hours, length } from "@/lib/format.ts";
import { looks } from "@/lib/looks.ts";
import { samplePeople } from "@/lib/sample.ts";
import { history, HISTORY_WEEKS } from "@/lib/score.ts";
import { currentMember } from "@/lib/session.ts";
import { savedWeeks } from "@/lib/weeks.ts";

export const dynamic = "force-dynamic";

const BESTS = [["steps", "Most steps", (n: number) => n.toLocaleString("en")], ["workouts", "Longest workout day", length], ["sleep", "Longest sleep", hours]] as const;

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const demo = isDemo(), me = demo ? null : await currentMember();
  if (!demo && !me) redirect("/");
  const { id } = await params;
  const people = demo ? samplePeople() : (await loadPeople(HISTORY_WEEKS * 7 + 7)).people;
  const p = people.find((x) => x.id === id);
  if (!p) notFound();
  const h = history(people, id, demo ? [] : await savedWeeks()), now = h.weeks[0]!;
  const cell = (shared: boolean, v: number | null, show: (n: number) => string) => (!shared || v == null ? <span aria-label={shared ? "No data" : "Not shared"}>·</span> : show(v));
  const hidden = ([["steps", "steps and workouts"], ["sleep", "sleep"]] as const).filter(([k]) => !p.share[k]).map(([, label]) => label);
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <header className="person">
        <Face {...looks(people).get(id)!} size="big" />
        <div>
          <h1>{p.name}</h1>
          <p>{!p.provider ? "No device connected" : `${count(now.points, "point")} this week`}{me?.id === id && <>. <Link href="/settings">Change your look</Link></>}</p>
        </div>
      </header>
      <ul className="facts">
        <li><strong>{h.weeksWon}</strong><small>{h.weeksWon === 1 ? "week won" : "weeks won"}</small></li>
        <li><strong>{h.points}</strong><small>{h.points === 1 ? "point" : "points"}</small></li>
        <li><strong>{h.streak}</strong><small>{h.streak === 1 ? "day" : "days"} in a row with a point</small></li>
      </ul>
      {hidden.length > 0 && <p className="banner">{p.name} isn’t sharing {hidden.join(" or ")}, so {hidden.length > 1 || p.share.sleep ? "those numbers aren’t" : "it isn’t"} shown. Points from settled weeks stay.</p>}
      <div className="boards">
        <section>
          <h2>Recent weeks</h2>
          <p className="note">Up to {HISTORY_WEEKS} weeks. Steps and sleep are daily averages, workouts are the week’s total. A highlighted score won the week.</p>
          <table className="weeks">
            <thead><tr><th scope="col">Week of</th><th scope="col">Steps</th><th scope="col">Workouts</th><th scope="col">Sleep</th><th scope="col">Points</th></tr></thead>
            <tbody>
              {h.weeks.map((w) => (
                <tr key={w.from}>
                  <th scope="row">{w.current ? "This week" : <Link href={`/week/${w.from}`}>{date(w.from)}</Link>}</th>
                  <td>{cell(p.share.steps, w.steps, (n) => n.toLocaleString("en"))}</td>
                  <td>{cell(p.share.workouts, w.workouts, length)}</td>
                  <td>{cell(p.share.sleep, w.sleep, hours)}</td>
                  <td>{w.won ? <span className="best">{w.points}<span className="sr">, won the week</span></span> : w.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>Best days</h2>
          <p className="note">From the same weeks</p>
          <ul className="bests">
            {BESTS.map(([k, label, show]) => {
              const b = h.best[k];
              return <li key={k}><span>{label}</span><strong>{b ? show(b.value) : "–"}</strong><small>{b ? date(b.day) : p.share[k] ? "Nothing yet" : "Not shared"}</small></li>;
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
