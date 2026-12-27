import { loadCheers, winnersKey, type Cheer } from "./cheers.ts";
import { seal } from "./crypto.ts";
import { loadPeople } from "./data.ts";
import { addDays } from "./dates.ts";
import { db } from "./db.ts";
import { emailReady, sendEmail } from "./email.ts";
import { appUrl } from "./env.ts";
import { count, date, names } from "./format.ts";
import { looks, type Look } from "./looks.ts";
import { APP_NAME } from "./messages.ts";
import { HISTORY_WEEKS, mondayOf, pastWeeks, sharedToday } from "./score.ts";
import { savedWeeks } from "./weeks.ts";

type Weeks = ReturnType<typeof pastWeeks>;

/** One line about how the newest week compares with the ones before it. */
export function fact(weeks: Weeks): string | null {
  const [w, ...before] = weeks, gap = (x: Weeks[number]) => x.points - (x.overall[x.top.length]?.points ?? 0);
  if (!w) return null;
  if (w.top.length > 1) return "A tie, so they share the week.";
  const { id, name } = w.top[0]!, won = (x: Weeks[number]) => x.top.length === 1 && x.top[0]!.id === id;
  let run = 1;
  for (let i = 0; i < before.length && won(before[i]!) && before[i]!.from === addDays(w.from, -7 * (i + 1)); i++) run++;
  if (run > 1) return `That’s ${run} weeks in a row for ${name}.`;
  if (before.length > 1) {
    if (!before.some((x) => x.top.some((t) => t.id === id))) return `It’s ${name}’s first win.`;
    if (before.every((x) => gap(x) > gap(w))) return `The closest week yet, decided by ${count(gap(w), "point")}.`;
    if (before.every((x) => gap(x) < gap(w))) return `The biggest win yet, by ${count(gap(w), "point")}.`;
  }
  const next = w.overall.filter((r) => r.rank === 2);
  return next.length ? `${names(next.map((r) => r.name))} ${next.length > 1 ? "were" : "was"} ${count(gap(w), "point")} behind.` : null;
}

const HEX = ["#e8679f", "#c49014", "#4c9be8", "#3fae6a", "#a07be8", "#e8703a"]; // the same six as globals.css
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FONT = "font-family:'Red Hat Display',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;";
const para = (s: string, style = "") => (s ? `<p style="${FONT}margin:0 0 20px;font-size:16px;line-height:1.5;color:#fffef2;${style}">${s}</p>` : "");

export type PodWeek = { pod: { id: string; name: string }; weeks: Weeks; look: Map<string, Look>; cheers: Cheer[] };
/** One pod's result. `several` adds the pod's name, for people in more than one. */
function part(me: { id: string }, { pod, weeks, look, cheers }: PodWeek, url: string, several: boolean) {
  const w = weeks[0]!, mine = w.overall.find((r) => r.id === me.id), iWon = w.top.some((t) => t.id === me.id);
  const title = iWon && w.top.length === 1 ? "You won the week" : `${names(w.top.map((t) => t.name))} won the week`, odd = fact(weeks);
  const got = cheers.filter((c) => c.member_id !== me.id && w.scored.some((r) => r.metric === c.metric && r.winners[c.day]?.includes(me.id) && winnersKey(r.winners[c.day]!) === c.winners)).length;
  const you = [
    mine?.points ? `You got ${count(mine.points, "point")}: ${names(w.scored.flatMap((r) => (mine[r.metric] ? [`${mine[r.metric]} for ${r.metric}`] : [])))}.` : mine ? "No points for you this time. It all starts again today." : null,
    got ? `Your wins got ${count(got, "cheer")}.` : null,
  ].filter(Boolean).join(" ");
  const late = w.final ? "" : `Late uploads can still change this until ${date(w.settles)}.`;
  const link = `${url}/open/${pod.id}/${w.from}`, tell = `with ${count(w.points, "point")}${w.top.length > 1 ? " each" : ""}.`;
  const text = [several && pod.name.toUpperCase(), `${title}, ${tell} ${odd ?? ""}`.trim(), w.overall.map((r) => `${r.rank}. ${r.name}: ${r.points}`).join("\n"), you, `See the whole week: ${link}`, late].filter(Boolean).join("\n\n");
  const row = (r: Weeks[number]["overall"][number]) => {
    const first = r.rank === 1, ink = first ? "#1b1917" : "#fffef2", c = look.get(r.id);
    return `<tr><td style="padding:14px 16px;background:${first ? "#fbfbdc" : "#1b1917"};border-top:1px solid #4b4640;width:16px"><div style="width:16px;height:16px;border-radius:50%;background:${c ? HEX[c.colour] : "#b3aca1"}"></div></td>`
      + `<td style="${FONT}padding:14px 0;background:${first ? "#fbfbdc" : "#1b1917"};border-top:1px solid #4b4640;font-size:18px;color:${ink}">${esc(r.name)}</td>`
      + `<td align="right" style="${FONT}padding:14px 16px;background:${first ? "#fbfbdc" : "#1b1917"};border-top:1px solid #4b4640;font-size:24px;color:${ink}">${r.points}</td></tr>`;
  };
  const html = (several ? para(esc(pod.name), "margin:0 0 4px;color:#b3aca1;") : "")
    + `<h1 style="${FONT}margin:0 0 8px;font-size:${several ? 28 : 36}px;line-height:1.1;font-weight:500;letter-spacing:-1px;color:#fffef2">${esc(title)}</h1>`
    + para(`${date(w.from)} to ${date(w.to)}, ${tell}${odd ? ` ${esc(odd)}` : ""}`, "color:#b3aca1;")
    + `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #4b4640;border-top:0;margin-bottom:24px">${w.overall.map(row).join("")}</table>`
    + para(esc(you))
    + `<a href="${link}" style="${FONT}display:block;padding:15px;border-radius:8px;background:#fbfbdc;color:#1b1917;font-size:16px;font-weight:600;text-align:center;text-decoration:none;margin-bottom:24px">See the whole week</a>`
    + para(late, "font-size:14px;color:#b3aca1;");
  return { title, text, html };
}

/** Points only. Health numbers stay out of email. One email covers every pod someone is in. */
export function compose({ me, results, url, stop }: { me: { id: string; name: string }; results: PodWeek[]; url: string; stop: string }) {
  const several = results.length > 1, parts = results.map((r) => part(me, r, url, several));
  const subject = several ? "Who won the week in your pods" : parts[0]!.title;
  const text = [`Hi ${me.name},`, ...parts.map((p) => p.text), `Stop these emails: ${stop}`].join("\n\n") + "\n";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><title>${esc(subject)}</title></head>`
    + `<body style="margin:0;padding:0;background:#1b1917"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1b1917"><tr><td align="center" style="padding:32px 16px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px"><tr><td>`
    + `<img src="${url}/icon-192.png" width="48" height="48" alt="${APP_NAME}" style="display:block;border-radius:11px;margin-bottom:24px">`
    + parts.map((p) => p.html).join(`<div style="border-top:1px solid #4b4640;margin:8px 0 32px"></div>`)
    + para(`You get this on Mondays because you’re in ${several ? "these pods" : "the pod"}. <a href="${stop}" style="color:#b3aca1">Stop these emails</a>`, "font-size:14px;color:#b3aca1;margin:0;")
    + `</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}

const YEAR = 365 * 86_400;
export const stopToken = (id: string) => seal("stop-email", { id }, YEAR);

/** Runs after each day's sync. Goes out on Monday, or Tuesday to anyone Monday's didn't reach. */
export async function sendWeekly(): Promise<number> {
  if (!emailReady()) return 0;
  const sql = db(), results = new Map<string, PodWeek[]>(); // by member
  let from = "";
  for (const pod of await sql<{ id: string; name: string }[]>`select id, name from pods order by created_at`) {
    const { people } = await loadPeople(pod.id, HISTORY_WEEKS * 7 + 14);
    if (!people.length) continue;
    const today = sharedToday(people), monday = mondayOf(today), last = addDays(monday, -7);
    if (today > addDays(monday, 1)) continue;
    const weeks = pastWeeks(people, await savedWeeks(pod.id));
    if (weeks[0]?.from !== last) continue; // nobody won anything
    from = last;
    const result = { pod, weeks, look: looks(people), cheers: await loadCheers(pod.id, last, addDays(last, 6)) };
    // Someone who joined this week had no part in it.
    for (const p of people) if (!p.from || p.from < monday) results.set(p.id, [...(results.get(p.id) ?? []), result]);
  }
  if (!results.size) return 0;
  const due = await sql<{ id: string; name: string; email: string }[]>`select m.id, m.name, m.email from members m join connections c on c.member_id = m.id
    where m.id in ${sql([...results.keys()])} and m.email is not null and m.weekly_email and m.weekly_sent is distinct from ${from}::date`;
  let sent = 0;
  for (const m of due) {
    // Claimed first, so two runs at once can't both send it.
    const [claimed] = await sql`update members set weekly_sent = ${from} where id = ${m.id} and weekly_email and weekly_sent is distinct from ${from}::date returning 1`;
    if (!claimed) continue;
    if (sent) await new Promise((r) => setTimeout(r, 600)); // Resend only takes a few a second
    const t = encodeURIComponent(stopToken(m.id));
    try {
      await sendEmail({
        to: m.email, ...compose({ me: m, results: results.get(m.id)!, url: appUrl(), stop: `${appUrl()}/unsubscribe?t=${t}` }), once: `weekly-${from}-${m.id}`,
        headers: { "List-Unsubscribe": `<${appUrl()}/api/unsubscribe?t=${t}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      sent++;
    } catch (e) {
      console.error(`weekly email failed: ${e instanceof Error ? e.message : "unknown"}`);
      await sql`update members set weekly_sent = null where id = ${m.id}`; // tried again tomorrow
    }
  }
  return sent;
}
