import { cookies } from "next/headers";
import { db } from "./db.ts";
import { seal, unseal } from "./crypto.ts";
import type { Member } from "./types.ts";

const YEAR = 365 * 86400;
const opts = (maxAge: number) => ({
  httpOnly: true, sameSite: "lax" as const, secure: process.env.APP_URL?.startsWith("https") ?? false, path: "/", maxAge,
});

export async function currentMember(): Promise<Member | null> {
  const s = unseal<{ id: string; v: number }>("member", (await cookies()).get("member")?.value);
  if (!s) return null;
  const [m] = await db()<Member[]>`select * from members where id = ${s.id} and session_version = ${s.v}`;
  return m ?? null;
}
export async function signIn(m: Pick<Member, "id" | "session_version">) {
  (await cookies()).set("member", seal("member", { id: m.id, v: m.session_version }, YEAR), opts(YEAR));
}
export async function isAdmin() {
  return unseal<boolean>("admin", (await cookies()).get("admin")?.value) === true;
}
export async function signInAdmin() {
  (await cookies()).set("admin", seal("admin", true, 3600), opts(3600));
}
export async function signOut() {
  (await cookies()).delete("member");
}
/** The address a code was sent to, so only the browser that asked can use it. */
export async function setLoginEmail(email: string | null) {
  const jar = await cookies();
  if (email) jar.set("login", seal("login", email, 900), opts(900));
  else jar.delete("login");
}
export async function loginEmail() {
  return unseal<string>("login", (await cookies()).get("login")?.value);
}
export type OAuthState = { state: string; memberId: string; provider: string; joining?: boolean };
export async function setOAuthState(s: OAuthState) {
  (await cookies()).set("oauth", seal("oauth", s, 600), opts(600));
}
export async function takeOAuthState(): Promise<OAuthState | null> {
  const jar = await cookies();
  const s = unseal<OAuthState>("oauth", jar.get("oauth")?.value);
  jar.delete("oauth");
  return s;
}
