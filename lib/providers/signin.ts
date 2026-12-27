import type { DayRow } from "../types.ts";
import { fetchFitbit, fitbitOAuth, revokeFitbit } from "./fitbit.ts";
import type { OAuthConfig, Tokens } from "./oauth.ts";
import { fetchOura, ouraOAuth, revokeOura } from "./oura.ts";
import { fetchWhoop, revokeWhoop, whoopOAuth } from "./whoop.ts";

type Service = { config: OAuthConfig; fetch: (token: string, from: string, today: string) => Promise<DayRow[]>; revoke: (t: Tokens) => Promise<unknown> };
/** The services people connect by signing in. */
export const SIGN_IN: Record<OAuthConfig["name"], Service> = {
  whoop: { config: whoopOAuth, fetch: fetchWhoop, revoke: (t) => revokeWhoop(t.access) },
  oura: { config: ouraOAuth, fetch: fetchOura, revoke: (t) => revokeOura(t.access) },
  fitbit: { config: fitbitOAuth, fetch: fetchFitbit, revoke: revokeFitbit },
};
export const signInService = (name: string): Service | null => (Object.hasOwn(SIGN_IN, name) ? SIGN_IN[name as OAuthConfig["name"]] : null);
/** Fitbit needs its own Google setup, so it stays hidden until that is done. */
export const fitbitReady = () => !!(process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET);
