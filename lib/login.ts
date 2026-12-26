import { randomInt } from "node:crypto";
import { mac, safeEqual } from "./crypto.ts";
import { db } from "./db.ts";
import { env } from "./env.ts";
import { APP_NAME } from "./messages.ts";
import type { Member } from "./types.ts";

const MINUTES = 10, MAX_GUESSES = 5, MAX_PER_HOUR = 5;

export const emailLoginReady = () => Boolean(process.env.RESEND_API_KEY && process.env.LOGIN_EMAIL_FROM);
export const cleanEmail = (s: string) => s.trim().toLowerCase();
export const looksLikeEmail = (s: string) => s.length <= 254 && /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(s);
/** Six digits are easy to try offline, so they're keyed with APP_SECRET, which isn't in the database. */
const codeHash = (memberId: string, code: string) => mac(`login-code.${memberId}.${code}`);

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
  const res = await fetch(`${process.env.RESEND_API_HOST ?? "https://api.resend.com"}/emails`, {
    method: "POST", signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env("LOGIN_EMAIL_FROM"), to: [m.email], subject: `${code} is your ${APP_NAME} code`,
      text: `Hi ${m.name},\n\nYour ${APP_NAME} code is ${code}\n\nType it into the app within ${MINUTES} minutes. If you didn't ask for it, you can ignore this email. Don't share the code with anyone.\n`,
    }),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}`);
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
