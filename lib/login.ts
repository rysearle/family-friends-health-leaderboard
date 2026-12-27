import { randomInt } from "node:crypto";
import { hash, mac, randomToken, safeEqual } from "./crypto.ts";
import { db } from "./db.ts";
import { sendEmail } from "./email.ts";
import { APP_NAME } from "./messages.ts";
import type { Member } from "./types.ts";

const MINUTES = 10, MAX_GUESSES = 5, MAX_PER_HOUR = 5;

export { emailReady as emailLoginReady } from "./email.ts";
export const cleanEmail = (s: string) => s.trim().toLowerCase();
export const looksLikeEmail = (s: string) => s.length <= 254 && /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(s);
/** Six digits are easy to try offline, so they're keyed with APP_SECRET, which isn't in the database. */
const codeHash = (memberId: string, code: string) => mac(`login-code.${memberId}.${code}`);

const codeEmail = (code: string, hi = "Hi") => ({
  subject: `${code} is your ${APP_NAME} code`,
  text: `${hi},\n\nYour ${APP_NAME} code is ${code}\n\nType it into the app within ${MINUTES} minutes. If you didn't ask for it, you can ignore this email. Don't share the code with anyone.\n`,
});

/** Emails a code if the address belongs to someone. Says nothing either way. */
export async function sendCode(email: string): Promise<void> {
  const [m] = await db()<Member[]>`select * from members where lower(email) = ${email}`;
  if (!m) return;
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  // One statement, so two requests at once can't both get past the limits.
  // The minute's wait only applies while the last code still works. Once it's used, the next browser needs its own.
  const [allowed] = await db()`
    insert into login_codes as l (member_id, code_hash, expires_at)
    values (${m.id}, ${codeHash(m.id, code)}, now() + ${MINUTES} * interval '1 minute')
    on conflict (member_id) do update set
      code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
      hour_started_at = case when l.hour_started_at < now() - interval '1 hour' then now() else l.hour_started_at end,
      sent_this_hour = case when l.hour_started_at < now() - interval '1 hour' then 1 else l.sent_this_hour + 1 end
    where (l.code_hash is null or l.sent_at < now() - interval '1 minute')
      and (l.sent_this_hour < ${MAX_PER_HOUR} or l.hour_started_at < now() - interval '1 hour')
    returning 1`;
  if (!allowed) return;
  await sendEmail({ to: m.email!, ...codeEmail(code, `Hi ${m.name}`) });
}

/** Uses up a guess, then checks it. A right code works once. */
export async function checkCode(email: string, code: string): Promise<Member | null> {
  const [m] = await db()<Member[]>`select * from members where lower(email) = ${email}`;
  if (!m) return null;
  const [l] = await db()`update login_codes set attempts = attempts + 1
    where member_id = ${m.id} and code_hash is not null and expires_at > now() and attempts < ${MAX_GUESSES} returning code_hash`;
  const given = codeHash(m.id, code);
  if (!l || !safeEqual(l.code_hash, given)) return null;
  const [used] = await db()`update login_codes set code_hash = null where member_id = ${m.id} and code_hash = ${given} returning 1`;
  return used ? m : null;
}

// ---- New people, who arrive with a pod's invite link ----
const MAX_SIGNUPS = 30; // new addresses a day for each pod, so a leaked link can't be used to send much email
const newHash = (email: string, code: string) => mac(`signup-code.${email}.${code}`);
const isMember = async (email: string) => (await db()`select 1 from members where lower(email) = ${email}`).length > 0;

/** Emails a code to join with. `who` is null when they ask for another. Existing people get the usual one. */
export async function sendJoinCode(email: string, podId: string, who: { name: string; timezone: string } | null): Promise<void> {
  if (await isMember(email)) return sendCode(email);
  const sql = db(), code = String(randomInt(1_000_000)).padStart(6, "0");
  if (who) {
    const [{ n }] = await sql<[{ n: number }]>`select count(*)::int as n from signups where pod_id = ${podId} and email <> ${email} and sent_at > now() - interval '1 day'`;
    if (n >= MAX_SIGNUPS) return;
    // Holds their name, with no code yet. Sending below sets one.
    await sql`insert into signups (email, pod_id, name, timezone, expires_at, sent_this_hour) values (${email}, ${podId}, ${who.name}, ${who.timezone}, now(), 0)
      on conflict (email) do update set pod_id = excluded.pod_id, name = excluded.name, timezone = excluded.timezone`;
  }
  const [allowed] = await sql`
    update signups set code_hash = ${newHash(email, code)}, expires_at = now() + ${MINUTES} * interval '1 minute', attempts = 0, sent_at = now(),
      hour_started_at = case when hour_started_at < now() - interval '1 hour' then now() else hour_started_at end,
      sent_this_hour = case when hour_started_at < now() - interval '1 hour' then 1 else sent_this_hour + 1 end
    where email = ${email} and (code_hash is null or sent_at < now() - interval '1 minute')
      and (sent_this_hour < ${MAX_PER_HOUR} or hour_started_at < now() - interval '1 hour')
    returning 1`;
  // Neither the name nor the pod goes in, because whoever has the link can type anything there.
  if (allowed) await sendEmail({ to: email, ...codeEmail(code) });
}

/** Checks a new person's code and makes their account. A right code works once. */
export async function signUp(email: string, code: string): Promise<Member | null> {
  const sql = db(), given = newHash(email, code);
  const [s] = await sql`update signups set attempts = attempts + 1
    where email = ${email} and code_hash is not null and expires_at > now() and attempts < ${MAX_GUESSES} returning code_hash`;
  if (!s || !safeEqual(s.code_hash, given)) return null;
  return sql.begin(async (tx) => {
    const [used] = await tx`delete from signups where email = ${email} and code_hash = ${given} returning name, timezone`;
    if (!used) return null;
    const [m] = await tx<Member[]>`insert into members (name, email, timezone, invite_hash) values (${used.name}, ${email}, ${used.timezone}, ${hash(randomToken())})
      on conflict do nothing returning *`;
    return m ?? null;
  });
}
export async function clearSignUps() {
  await db()`delete from signups where sent_at < now() - interval '1 day'`;
}
