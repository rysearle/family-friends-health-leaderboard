import { isDemo } from "@/lib/env.ts";
import { AppleInputError } from "@/lib/providers/apple.ts";
import { receiveApple } from "@/lib/apple.ts";

export const maxDuration = 30;
const MAX_BYTES = 4_000_000;
// Plain text, because the Shortcut shows it on the phone.
const say = (text: string, status = 200) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function POST(req: Request) {
  if (isDemo()) return say("Not available with sample data.", 404);
  const key = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization")?.trim() ?? "")?.[1];
  if (!key) return say("No key was sent. Check the Authorization header is Bearer, a space, then your key.", 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return say("That is too much data at once. Ask for fewer days.", 413);
  try {
    const result = await receiveApple(key, async () => {
      const text = await req.text();
      if (text.length > MAX_BYTES) throw new AppleInputError("That is too much data at once. Ask for fewer days.");
      let body: unknown;
      try { body = JSON.parse(text); } catch { throw new AppleInputError("The request body wasn't JSON. Set Request Body to JSON."); }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppleInputError("The request body should be a set of named fields.");
      return body as Record<string, unknown>;
    });
    return result ? say(result) : say("That key isn't valid any more. Make a new one in the leaderboard's settings.", 401);
  } catch (e) {
    if (e instanceof AppleInputError) return say(e.message, 400);
    console.error(`apple upload failed: ${e instanceof Error ? e.message : "unknown"}`);
    return say("Something went wrong on the leaderboard's side. It will work again later.", 500);
  }
}
