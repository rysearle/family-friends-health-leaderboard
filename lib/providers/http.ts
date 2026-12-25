/** The person has to reconnect: the token or key is no longer accepted. */
export class ReconnectError extends Error {}
export class ProviderError extends Error {}

/** Errors carry the path and status only. Never the token, headers or body. */
export async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const path = new URL(url).pathname;
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ProviderError(`${path} did not respond`);
  }
  if (res.status === 401) throw new ReconnectError(`${path} returned 401`);
  if (!res.ok) throw new ProviderError(`${path} returned ${res.status}`);
  return res;
}
export async function getJson<T = any>(url: string, token: string): Promise<T> {
  const res = await call(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
