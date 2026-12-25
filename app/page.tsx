import Link from "next/link";
import { Refresh } from "@/components/refresh.tsx";
import { loadPeople } from "@/lib/data.ts";
import { isDemo } from "@/lib/env.ts";
import { samplePeople } from "@/lib/sample.ts";
import { board, overall, type Board, type Entry } from "@/lib/score.ts";
import { currentMember } from "@/lib/session.ts";
import { METRICS, type Metric } from "@/lib/types.ts";

export const dynamic = "force-dynamic";

const PROVIDER = { whoop: "Whoop", oura: "Oura", garmin: "Garmin" };
const TITLE: Record<Metric, [string, string]> = {
  steps: ["Steps", "Daily average"],
  sleep: ["Sleep", "Nightly average, naps left out"],
  hrv: ["HRV", "Compared with your own usual. Higher wins"],
  rhr: ["Resting heart rate", "Compared with your own usual. Lower wins"],
  weight: ["Weight", "Change over 30 days. Not ranked"],
};
const signed = (n: number, digits: number, unit: string) => {
  const r = Number(n.toFixed(digits));
  return r === 0 ? `0${unit}` : `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(digits)}${unit}`;
};
function show(metric: Metric, e: Entry): [string, string] {
  switch (metric) {
    case "steps": return [Math.round(e.score).toLocaleString("en"), ""];
    case "sleep": { const m = Math.round(e.score); return [`${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`, ""]; }
    case "hrv": return [signed(e.score, 1, "%"), `${Math.round(e.raw)} ms`];
    case "rhr": return [signed(e.score, 1, "%"), `${Math.round(e.raw)} bpm`];
    case "weight": return [signed(e.score, 1, " kg"), `now ${e.raw.toFixed(1)} kg`];
  }
}

function MetricBoard({ b, colour }: { b: Board; colour: Map<string, number> }) {
  if (!b.entries.length && !b.waiting.length) return null;
  const relative = b.metric === "hrv" || b.metric === "rhr";
  const max = Math.max(...b.entries.map((e) => Math.abs(e.score)), relative ? 5 : 1);
  return (
    <section>
      <h2>{TITLE[b.metric][0]}</h2>
      <p className="note">{TITLE[b.metric][1]}</p>
      <ol className="rows">
        {b.entries.map((e) => {
          const [main, sub] = show(b.metric, e);
          const w = (Math.abs(e.score) / max) * (relative ? 50 : 100);
          return (
            <li key={e.id} data-person={colour.get(e.id)}>
              <span className="who">{b.metric !== "weight" && <b className="rank">{e.rank}</b>}{e.name}</span>
              <span className="val"><strong>{main}</strong>{sub && <small>{sub}</small>}</span>
              {b.metric !== "weight" && (
                <span className={relative ? "bar mid" : "bar"} aria-hidden="true">
                  <i style={relative ? { width: `${w}%`, left: e.score < 0 ? `${50 - w}%` : "50%" } : { width: `${w}%` }} />
                </span>
              )}
            </li>
          );
        })}
        {b.waiting.map((p) => <li key={p.id} className="waiting"><span className="who">{p.name}</span><span className="note">{p.reason}</span></li>)}
      </ol>
    </section>
  );
}

export default async function Page() {
  const demo = isDemo();
  if (!demo && !(await currentMember())) {
    return <><h1>Family leaderboard</h1><p>Open your invite link to get in. If you have lost it, ask whoever set this up for a new one.</p></>;
  }
  const { people, oldestSync, stale } = demo ? { people: samplePeople(), oldestSync: null, stale: false } : await loadPeople();
  const boards = METRICS.map((m) => board(people, m));
  const table = overall(people, boards);
  const colour = new Map(people.map((p, i) => [p.id, i % 6]));
  const lead = table.filter((r) => r.rank === 1 && r.points > 0);
  const title = !lead.length ? "Nobody has points yet" : lead.length === 1 ? `${lead[0]!.name} leads` : `${lead.map((l) => l.name).join(" and ")} are level`;
  return (
    <>
      {demo && <p className="banner">Sample people and numbers. Nothing is connected yet.</p>}
      <header>
        <h1>{title}</h1>
        <p className="note">Last 7 full days. Each stat pays 3, 2 and 1 points.</p>
      </header>
      <ol className="table">
        {table.map((r) => (
          <li key={r.id} data-person={colour.get(r.id)}>
            <b className="rank">{r.rank}</b>
            <span className="who">{r.name}<small>{r.provider ? PROVIDER[r.provider] : "Not connected"}</small></span>
            <span className="pts">{r.points}<small> pts</small></span>
          </li>
        ))}
      </ol>
      <div className="boards">{boards.map((b) => <MetricBoard key={b.metric} b={b} colour={colour} />)}</div>
      <footer>
        <Refresh stale={stale} />
        {oldestSync && <span>Everyone updated since {oldestSync.toISOString().slice(0, 16).replace("T", " ")} UTC</span>}
        {!demo && <Link href="/settings">Your device and sharing</Link>}
      </footer>
    </>
  );
}
