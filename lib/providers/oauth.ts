import { appUrl, env } from "../env.ts";
import { ProviderError, ReconnectError } from "./http.ts";

export type Tokens = { access: string; refresh: string; expiresAt: number };
export type OAuthConfig = { name: "whoop" | "oura"; authorize: string; token: string; scope: string };

const creds = (c: OAuthConfig) => ({
  client_id: env(`${c.name.toUpperCase()}_CLIENT_ID`),
  client_secret: env(`${c.name.toUpperCase()}_CLIENT_SECRET`),
});
export const redirectUri = (name: string) => `${appUrl()}/api/oauth/${name}`;

export function authorizeUrl(c: OAuthConfig, state: string) {
  const u = new URL(c.authorize);
  u.search = new URLSearchParams({
    response_type: "code", client_id: creds(c).client_id, redirect_uri: redirectUri(c.name), scope: c.scope, state,
  }).toString();
  return u.toString();
}

async function tokenRequest(c: OAuthConfig, params: Record<string, string>, oldRefresh = ""): Promise<Tokens> {
  const res = await fetch(c.token, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ ...params, ...creds(c) }),
  });
  if (res.status === 400 || res.status === 401) throw new ReconnectError(`${c.name} refused the sign-in`);
  if (!res.ok) throw new ProviderError(`${c.name} token endpoint returned ${res.status}`);
  const j = await res.json();
  const refresh = j.refresh_token ?? oldRefresh;
  if (!j.access_token || !refresh) throw new ProviderError(`${c.name} did not return a refresh token`);
  return { access: j.access_token, refresh, expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000 };
}
export const exchangeCode = (c: OAuthConfig, code: string) =>
  tokenRequest(c, { grant_type: "authorization_code", code, redirect_uri: redirectUri(c.name) });
export const refreshTokens = (c: OAuthConfig, t: Tokens) =>
  tokenRequest(c, { grant_type: "refresh_token", refresh_token: t.refresh, ...(c.name === "whoop" && { scope: "offline" }) }, t.refresh);
