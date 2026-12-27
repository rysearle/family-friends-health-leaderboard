import { randomBytes } from "node:crypto";
import { todayIn } from "./dates.ts";
import { db } from "./db.ts";
import type { Everyone } from "./looks.ts";

export const MAX_PEOPLE = 20, MAX_PODS = 10;
export type Pod = { id: string; name: string; code: string; owner: string; people: number };
const newCode = () => randomBytes(9).toString("base64url");
export const podName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 30).trim();

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** Whoever made it, or whoever has been in it longest if they've left. */
const owner = () => db()`(select member_id from pod_members o where o.pod_id = p.id order by (o.member_id = p.owner_id) desc nulls last, o.joined_at, o.member_id limit 1)`;
const size = () => db()`(select count(*)::int from pod_members n where n.pod_id = p.id)`;

/** The pods someone is in, in the order they joined. */
export async function podsOf(memberId: string): Promise<Pod[]> {
  return [...await db()<Pod[]>`select p.id, p.name, p.code, ${owner()} as owner, ${size()} as people
    from pod_members me join pods p on p.id = me.pod_id where me.member_id = ${memberId} order by me.joined_at, p.created_at`];
}
export async function podOf(memberId: string, podId: string): Promise<Pod | null> {
  return (await podsOf(memberId)).find((p) => p.id === podId) ?? null;
}
export async function podByCode(code: string): Promise<Pod | null> {
  const [p] = await db()<Pod[]>`select p.id, p.name, p.code, ${owner()} as owner, ${size()} as people from pods p where p.code = ${code}`;
  return p ?? null;
}
/** Someone and everyone they share a pod with, once each. */
export async function podmates(memberId: string): Promise<Everyone> {
  return [...await db()<Everyone>`select m.id, m.name, m.shape, m.colour from members m where m.id = ${memberId}
    or m.id in (select b.member_id from pod_members a join pod_members b on b.pod_id = a.pod_id where a.member_id = ${memberId}) order by m.created_at`];
}

export async function createPod(member: { id: string; timezone: string }, name: string): Promise<string | null> {
  return db().begin(async (tx) => {
    await tx`select 1 from members where id = ${member.id} for update`; // two taps at once can't both slip under the limit
    const [{ n }] = await tx<[{ n: number }]>`select count(*)::int as n from pod_members where member_id = ${member.id}`;
    if (n >= MAX_PODS) return null;
    const [p] = await tx<[{ id: string }]>`insert into pods (name, code, owner_id) values (${name}, ${newCode()}, ${member.id}) returning id`;
    await tx`insert into pod_members (pod_id, member_id, scores_from) values (${p.id}, ${member.id}, ${todayIn(member.timezone)})`;
    return p.id;
  });
}
/** Days before someone joins never score, so a newcomer can't change results that already stand. */
export async function joinPod(member: { id: string; timezone: string }, code: string): Promise<{ id: string } | "gone" | "full" | "many"> {
  return db().begin(async (tx) => {
    const [p] = await tx<{ id: string }[]>`select id from pods where code = ${code} for update`;
    if (!p) return "gone";
    const [c] = await tx<[{ here: number; people: number; pods: number }]>`select count(*) filter (where pod_id = ${p.id} and member_id = ${member.id})::int as here,
      count(*) filter (where pod_id = ${p.id})::int as people, count(*) filter (where member_id = ${member.id})::int as pods from pod_members`;
    if (c.here) return p;
    if (c.people >= MAX_PEOPLE) return "full";
    if (c.pods >= MAX_PODS) return "many";
    await tx`insert into pod_members (pod_id, member_id, scores_from) values (${p.id}, ${member.id}, ${todayIn(member.timezone)})`;
    return p;
  });
}
/** The last one out deletes the pod. */
export async function leavePod(memberId: string, podId: string): Promise<void> {
  if (!UUID.test(podId)) return;
  await db().begin(async (tx) => {
    await tx`select 1 from pods where id = ${podId} for update`;
    await tx`delete from pod_members where pod_id = ${podId} and member_id = ${memberId}`;
    await tx`delete from pods p where id = ${podId} and not exists (select 1 from pod_members where pod_id = p.id)`;
  });
}
export async function renamePod(podId: string, name: string) {
  await db()`update pods set name = ${name} where id = ${podId}`;
}
/** The old invite link stops working. */
export async function resetCode(podId: string) {
  await db()`update pods set code = ${newCode()} where id = ${podId}`;
}
/** Where the admin page adds people: the oldest pod, made if there isn't one yet. */
export async function firstPod(): Promise<{ id: string; name: string }> {
  const [p] = await db()<{ id: string; name: string }[]>`select id, name from pods order by created_at limit 1`;
  if (p) return p;
  const [made] = await db()<{ id: string; name: string }[]>`insert into pods (name, code) values ('Family and friends', ${newCode()}) returning id, name`;
  return made!;
}
