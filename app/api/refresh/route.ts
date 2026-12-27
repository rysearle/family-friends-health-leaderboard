import { validTimezone } from "@/lib/dates.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";
import { currentMember } from "@/lib/session.ts";
import { syncStale } from "@/lib/sync.ts";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (isDemo()) return Response.json({ synced: 0 });
  const m = await currentMember();
  if (!m) return new Response("Unauthorized", { status: 401 });
  // Keeps "today" right for someone who is travelling.
  const { timezone, pull } = await req.json().catch(() => ({}));
  if (typeof timezone === "string" && timezone !== m.timezone && validTimezone(timezone)) {
    await db()`update members set timezone = ${timezone} where id = ${m.id}`;
  }
  // Pulling down asks for fresh numbers, so it only waits a minute between checks.
  const results = await syncStale(pull === true ? 1 : 10, m.id);
  return Response.json({ synced: results.filter((r) => r === "ok").length });
}
