"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { newAppleKey, newWorkoutsKey } from "./apple.ts";
import { setCheer } from "./cheers.ts";
import { hash, randomToken, safeEqual } from "./crypto.ts";
import { validTimezone } from "./dates.ts";
import { db } from "./db.ts";
import { appUrl, env, isDemo } from "./env.ts";
import { canPick } from "./looks.ts";
import { checkCode, cleanEmail, emailLoginReady, looksLikeEmail, sendCode, sendJoinCode, signUp } from "./login.ts";
import { createPod, firstPod, joinPod, leavePod, MAX_PEOPLE, podByCode, podmates, podName, podOf, renamePod, resetCode, type Pod } from "./pods.ts";
import { garminToken } from "./providers/garmin.ts";
import { ReconnectError } from "./providers/http.ts";
import { authorizeUrl } from "./providers/oauth.ts";
import { ouraOAuth } from "./providers/oura.ts";
import { whoopOAuth } from "./providers/whoop.ts";
import { currentMember, isAdmin, loginEmail, setLoginEmail, setOAuthState, setPod, signIn, signInAdmin, signOut } from "./session.ts";
import { SAMPLE_PODS } from "./sample.ts";
import { stopWeekly } from "./stop-email.ts";
import { removeConnection, saveConnection, syncMember } from "./sync.ts";
import type { Member } from "./types.ts";

const need = async () => (isDemo() ? redirect("/") : (await currentMember()) ?? redirect("/"));
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const personName = (s: string) => s.replace(/\s+/g, " ").slice(0, 40).trim();
const joining = (f: FormData) => text(f, "from") === "welcome";
/** Someone who hasn't picked a look or connected anything goes through the joining steps first. */
async function firstPage(m: Member): Promise<string> {
  const [c] = await db()`select 1 from connections where member_id = ${m.id}`;
  return c || m.shape != null ? "/" : "/welcome";
}

export async function join(form: FormData) {
  if (isDemo()) redirect("/");
  const [m] = await db()<Member[]>`select * from members where invite_hash = ${hash(text(form, "token"))}`;
  if (!m) redirect("/");
  const tz = text(form, "timezone");
  if (validTimezone(tz)) await db()`update members set timezone = ${tz} where id = ${m.id}`;
  await signIn(m);
  redirect(await firstPage(m));
}

// ---- Email login ----
export async function requestCode(form: FormData) {
  if (isDemo() || !emailLoginReady()) redirect("/");
  const email = cleanEmail(text(form, "email")), invite = text(form, "invite"), again = !!text(form, "again");
  const pod = invite ? await podByCode(invite) : null, back = pod ? `/i/${pod.code}` : "/";
  if (invite && !pod) redirect("/i/gone");
  if (!looksLikeEmail(email)) redirect(`${back}?m=email`);
  const name = personName(text(form, "name")), tz = text(form, "timezone");
  if (pod && !again && !name) redirect(`${back}?m=noname`);
  if (pod && pod.people >= MAX_PEOPLE) redirect(back);
  await setLoginEmail({ email, invite: pod?.code });
  // Sent after the page has answered, so the wait doesn't give away who is on the list.
  after(() => (pod ? sendJoinCode(email, pod.id, again ? null : { name, timezone: validTimezone(tz) ? tz : "UTC" }) : sendCode(email)).catch((e) => console.error(`login email failed: ${e instanceof Error ? e.message : "unknown"}`)));
  redirect(again ? `${back}?m=sent` : back);
}
export async function verifyCode(form: FormData) {
  if (isDemo()) redirect("/");
  const to = await loginEmail();
  if (!to) redirect("/?m=expired");
  const { email, invite } = to, pod = invite ? await podByCode(invite) : null, back = pod ? `/i/${pod.code}` : "/";
  if (invite && !pod) redirect("/i/gone");
  const code = text(form, "code").replace(/\s/g, "");
  const right = /^\d{6}$/.test(code), room = pod && pod.people < MAX_PEOPLE;
  const m = right ? (await checkCode(email, code)) ?? (room ? await signUp(email, code) : null) : null;
  if (!m) redirect(`${back}?m=code`);
  await setLoginEmail(null);
  await signIn(m);
  if (pod) {
    const joined = await joinPod(m, pod.code);
    if (typeof joined === "string") redirect(back); // the page says why
    await setPod(joined.id);
  }
  redirect(await firstPage(m));
}
export async function forgetEmail() {
  const to = await loginEmail();
  await setLoginEmail(null);
  redirect(to?.invite ? `/i/${encodeURIComponent(to.invite)}` : "/");
}
export async function logOut() {
  await signOut();
  redirect("/");
}

export async function startOAuth(form: FormData) {
  const m = await need();
  const config = text(form, "provider") === "whoop" ? whoopOAuth : ouraOAuth;
  const state = randomToken();
  await setOAuthState({ state, memberId: m.id, provider: config.name, joining: joining(form) });
  redirect(authorizeUrl(config, state));
}

export async function connectGarmin(form: FormData) {
  const m = await need(), back = joining(form) ? "/welcome?step=device&m=" : "/settings?m=";
  const apiKey = text(form, "key");
  if (!/^[\x21-\x7e]{8,4096}$/.test(apiKey)) redirect(`${back}badkey`);
  try {
    await garminToken(apiKey); // proves the key works before it is stored
  } catch (e) {
    redirect(`${back}${e instanceof ReconnectError ? "badkey" : "garmindown"}`);
  }
  await saveConnection(m.id, "garmin", { apiKey });
  redirect(`${back}${(await syncMember(m.id)) === "ok" ? "connected" : "nosync"}`);
}

export async function connectApple(_: string | null): Promise<string | null> {
  return newAppleKey((await need()).id);
}

export async function addAppleWorkouts(_: string | null): Promise<string | null> {
  return newWorkoutsKey((await need()).id);
}

export async function disconnect() {
  const m = await need();
  await removeConnection(m.id);
  redirect("/settings?m=disconnected");
}

export async function saveProfile(form: FormData) {
  const m = await need(), back = joining(form) ? "/welcome?m=" : "/settings?m=";
  const name = personName(text(form, "name"));
  if (!name) redirect(`${back}noname`);
  const picked = (k: string) => (/^\d$/.test(text(form, k)) ? Number(text(form, k)) : -1);
  const look = { shape: picked("shape"), colour: picked("colour") };
  const said = await db().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('profiles'))`; // two people can't take the same look at once
    const others = (await podmates(m.id)).filter((o) => o.id !== m.id);
    if (others.some((o) => o.name.toLowerCase() === name.toLowerCase())) return "nametaken";
    if (!canPick(look, others)) return "looktaken";
    await tx`update members set name = ${name}, shape = ${look.shape}, colour = ${look.colour} where id = ${m.id}`;
    return "saved";
  });
  redirect(said === "saved" && joining(form) ? "/welcome?step=share" : `${back}${said}`);
}

export async function saveSharing(form: FormData) {
  const m = await need();
  const on = (k: string) => form.get(k) === "on";
  await db()`update members set share_steps = ${on("steps")}, share_sleep = ${on("sleep")}, share_hrv = ${on("hrv")},
    share_rhr = ${on("rhr")} where id = ${m.id}`;
  redirect(joining(form) ? "/welcome?step=device" : "/settings?m=saved");
}

export async function saveEmails(form: FormData) {
  const m = await need();
  await db()`update members set weekly_email = ${form.get("weekly") === "on"} where id = ${m.id}`;
  redirect("/settings?m=saved");
}
export async function stopEmails(form: FormData) {
  if (isDemo()) redirect("/");
  redirect((await stopWeekly(text(form, "t"))) ? "/unsubscribe?done=1" : "/unsubscribe");
}
export async function cheer(pod: unknown, day: unknown, metric: unknown, emoji: unknown, on: unknown): Promise<boolean> {
  if (isDemo()) return true; // sample data, so it only shows until the page is reloaded
  const m = await currentMember();
  return !!m && !!(await podOf(m.id, String(pod))) && setCheer(String(pod), m.id, String(day), String(metric), String(emoji), on === true);
}

// ---- Pods ----
export async function switchPod(form: FormData) {
  const id = text(form, "pod");
  if (isDemo() ? SAMPLE_PODS.some((p) => p.id === id) : await podOf((await need()).id, id)) await setPod(id);
  redirect("/");
}
export async function startPod(form: FormData) {
  const m = await need(), name = podName(text(form, "name"));
  if (!name) redirect("/pod/new?m=noname");
  const id = await createPod(m, name);
  if (!id) redirect("/pod/new?m=many");
  await setPod(id);
  redirect("/pod");
}
export async function acceptInvite(form: FormData) {
  const m = await need(), code = text(form, "invite");
  const joined = await joinPod(m, code);
  if (typeof joined === "string") redirect(`/i/${encodeURIComponent(code)}${joined === "many" ? "?m=many" : ""}`);
  await setPod(joined.id);
  redirect(await firstPage(m));
}
export async function leave(form: FormData) {
  const m = await need();
  await leavePod(m.id, text(form, "pod"));
  redirect("/");
}
/** Only the pod's owner gets past this. */
async function owned(form: FormData): Promise<Pod> {
  const m = await need(), pod = await podOf(m.id, text(form, "pod"));
  return pod?.owner === m.id ? pod : redirect("/pod");
}
export async function savePodName(form: FormData) {
  const pod = await owned(form), name = podName(text(form, "name"));
  if (name) await renamePod(pod.id, name);
  redirect(`/pod?m=${name ? "saved" : "noname"}`);
}
export async function newPodLink(form: FormData) {
  await resetCode((await owned(form)).id);
  redirect("/pod?m=newlink");
}
/** Changes the link too, or they could walk straight back in. */
export async function removeFromPod(form: FormData) {
  const pod = await owned(form), id = text(form, "id");
  if (id !== pod.owner && (await podOf(id, pod.id))) {
    await leavePod(id, pod.id);
    await resetCode(pod.id);
  }
  redirect("/pod?m=removed");
}

// ---- Admin ----
export async function adminSignIn(form: FormData) {
  if (isDemo()) redirect("/");
  const secret = env("ADMIN_SECRET");
  if (secret.length < 24) throw new Error("ADMIN_SECRET must be at least 24 characters");
  if (!safeEqual(text(form, "secret"), secret)) redirect("/admin?m=wrong");
  await signInAdmin();
  redirect("/admin");
}
export type InviteState = { name: string; link: string } | null;
export async function createInvite(_: InviteState, form: FormData): Promise<InviteState> {
  if (isDemo() || !(await isAdmin())) redirect("/admin");
  const token = randomToken(), id = text(form, "id");
  let name = text(form, "name").slice(0, 40);
  if (id) {
    // A new link also signs out every device that used the old one.
    const [m] = await db()`update members set invite_hash = ${hash(token)}, session_version = session_version + 1 where id = ${id} returning name`;
    if (!m) return null;
    name = m.name;
  } else {
    if (!name) return null;
    const pod = await firstPod();
    await db()`with m as (insert into members (name, invite_hash) values (${name}, ${hash(token)}) returning id) insert into pod_members (pod_id, member_id) select ${pod.id}, id from m`;
  }
  revalidatePath("/admin");
  return { name, link: `${appUrl()}/join/${token}` };
}
export async function saveEmail(form: FormData) {
  if (isDemo() || !(await isAdmin())) redirect("/admin");
  const email = cleanEmail(text(form, "email"));
  if (email && !looksLikeEmail(email)) redirect("/admin?m=email");
  try {
    await db()`update members set email = ${email || null} where id = ${text(form, "id")}`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") redirect("/admin?m=taken");
    throw e;
  }
  // A code already on its way to the old address stops working.
  await db()`update login_codes set code_hash = null where member_id = ${text(form, "id")}`;
  redirect("/admin?m=saved");
}
export async function removeMember(form: FormData) {
  if (isDemo() || !(await isAdmin())) redirect("/admin");
  const id = text(form, "id");
  await removeConnection(id);
  await db()`delete from members where id = ${id}`;
  await db()`delete from pods p where not exists (select 1 from pod_members where pod_id = p.id)`;
  redirect("/admin");
}
