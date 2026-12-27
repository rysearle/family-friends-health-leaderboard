import Link from "next/link";
import { redirect } from "next/navigation";
import { Face } from "@/components/glyph.tsx";
import { boardOf, here } from "@/lib/here.ts";
import { count, date, names } from "@/lib/format.ts";
import { looks } from "@/lib/looks.ts";
import { HISTORY_WEEKS, pastWeeks } from "@/lib/score.ts";

export const dynamic = "force-dynamic";

export default async function Weeks() {
  const at = await here();
  if (!at?.pod) redirect("/");
  const { people, saved } = await boardOf(at, at.pod, HISTORY_WEEKS * 7 + 14);
  const weeks = pastWeeks(people, saved), look = looks(people);
  const won = people.map((p) => ({ ...p, n: weeks.filter((w) => w.final && w.top.some((t) => t.id === p.id)).length })).filter((p) => p.n).sort((a, b) => b.n - a.n);
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <h1>Past weeks</h1>
      {at.pods.length > 1 && <p>{at.pod.name}</p>}
      {!weeks.length && <p>The first result shows here once a week is over.</p>}
      {won.length > 0 && (
        <section>
          <h2>Weeks won</h2>
          <ul className="tally">{won.map((p) => <li key={p.id}><Face {...look.get(p.id)} /><strong>{p.n}</strong><Link className="name" href={`/person/${p.id}`}>{p.name}</Link></li>)}</ul>
        </section>
      )}
      {weeks.length > 0 && (
        <section>
          <h2>Every week</h2>
          <ol className="table past">
            {weeks.map((w) => (
              <li key={w.from}>
                <span className="faces">{w.top.map((t) => <Face key={t.id} {...look.get(t.id)} />)}</span>
                <span className="who"><Link href={`/week/${w.from}`}>{names(w.top.map((t) => t.name))}</Link><small>{date(w.from)} to {date(w.to)}{!w.final && ", not settled yet"}</small></span>
                <span className="pts" aria-label={count(w.points, "point")}>{w.points}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
