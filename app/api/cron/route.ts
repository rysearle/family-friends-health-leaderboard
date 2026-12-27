import { safeEqual } from "@/lib/crypto.ts";
import { env, isDemo } from "@/lib/env.ts";
import { clearSignUps } from "@/lib/login.ts";
import { syncStale } from "@/lib/sync.ts";
import { sendWeekly } from "@/lib/weekly-email.ts";
import { saveWeeks } from "@/lib/weeks.ts";

export const maxDuration = 60;

/** Any scheduler can call this with "Authorization: Bearer <CRON_SECRET>". Vercel sends that by itself. */
export async function GET(req: Request) {
  if (isDemo()) return Response.json({ demo: true });
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${env("CRON_SECRET")}`)) return new Response("Unauthorized", { status: 401 });
  const results = await syncStale(10);
  const weeks = await saveWeeks();
  await clearSignUps();
  const emails = await sendWeekly();
  return Response.json({ weeks, emails, synced: results.filter((r) => r === "ok").length, failed: results.filter((r) => r === "failed").length });
}
