import { unseal } from "./crypto.ts";
import { db } from "./db.ts";

export const readStopToken = (t: string) => unseal<{ id: string }>("stop-email", t);
export async function stopWeekly(t: string): Promise<boolean> {
  const s = readStopToken(t);
  if (!s) return false;
  await db()`update members set weekly_email = false where id = ${s.id}`;
  return true;
}
