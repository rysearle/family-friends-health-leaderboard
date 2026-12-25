/** The person has to reconnect: the token or key is no longer accepted. */
export class ReconnectError extends Error {}
export class ProviderError extends Error {
  /** HTTP status, or undefined when there was no reply at all. */
  constructor(message: string, readonly status?: number) { super(message); }
}

// Node otherwise announces itself as just "node", which some firewalls turn away.
const USER_AGENT = "family-leaderboard/0.1 (+https://github.com/rysearle/family-friends-health-leaderboard)";

/** Errors carry the path and status only. Never the token, headers or body. */
export async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const path = new URL(url).pathname;
  const headers = new Headers(init.headers);
  headers.set("User-Agent", USER_AGENT);
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    const cause = e instanceof Error ? (e.cause as { code?: string } | undefined)?.code ?? e.name : "unknown";
    throw new ProviderError(`${path} did not respond (${cause})`);
  }
  if (res.status === 401) throw new ReconnectError(`${path} returned 401`);
  if (!res.ok) throw new ProviderError(`${path} returned ${res.status}`, res.status);
  return res;
}
export async function getJson<T = any>(url: string, token: string): Promise<T> {
  const res = await call(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
