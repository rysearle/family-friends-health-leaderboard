import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { garminToken } from "../lib/providers/garmin.ts";
import { ProviderError, ReconnectError } from "../lib/providers/http.ts";

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
function replies(...statuses: (number | "silent")[]) {
  const seen: Headers[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    seen.push(new Headers(init.headers));
    const s = statuses[seen.length - 1]!;
    if (s === "silent") throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    return new Response(s === 200 ? "jwt\n" : "", { status: s });
  }) as typeof fetch;
  return seen;
}
test("garmin token: identifies itself and sends the key", async () => {
  const seen = replies(200);
  assert.equal(await garminToken("k"), "jwt");
  assert.equal(seen[0]!.get("authorization"), "ApiKey k");
  assert.match(seen[0]!.get("user-agent")!, /^family-leaderboard/);
});
test("garmin token: retries once when Garmin is silent or broken", async () => {
  for (const first of ["silent", 503] as const) { replies(first, 200); assert.equal(await garminToken("k"), "jwt"); }
});
test("garmin token: a refusal is not retried, and the key stays out of the error", async () => {
  const seen = replies(403);
  await assert.rejects(garminToken("secret-key"), (e) => e instanceof ProviderError && e.status === 403 && !e.message.includes("secret-key"));
  assert.equal(seen.length, 1);
  replies(401);
  await assert.rejects(garminToken("k"), ReconnectError);
});
