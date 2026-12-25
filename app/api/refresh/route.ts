import { isDemo } from "@/lib/env.ts";
import { currentMember } from "@/lib/session.ts";
import { syncStale } from "@/lib/sync.ts";

export const maxDuration = 60;

export async function POST() {
  if (isDemo()) return Response.json({ synced: 0 });
  if (!(await currentMember())) return new Response("Unauthorized", { status: 401 });
  const results = await syncStale(60);
  return Response.json({ synced: results.filter((r) => r === "ok").length });
}
