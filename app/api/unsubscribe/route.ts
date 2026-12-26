import { isDemo } from "@/lib/env.ts";
import { stopWeekly } from "@/lib/stop-email.ts";

/** The unsubscribe button that mail apps show. A GET changes nothing, because mail scanners open every link. */
export async function POST(req: Request) {
  const ok = !isDemo() && (await stopWeekly(new URL(req.url).searchParams.get("t") ?? ""));
  return new Response(ok ? "Stopped" : "That link has expired", { status: ok ? 200 : 400 });
}
