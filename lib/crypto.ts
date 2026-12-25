import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env.ts";

const key = () => {
  const raw = env("TOKEN_ENCRYPTION_KEY");
  if (raw.length < 32) throw new Error("TOKEN_ENCRYPTION_KEY must be at least 32 characters");
  return createHash("sha256").update(raw).digest();
};

/** AES-256-GCM. The member id is bound in, so a row copied to another member won't decrypt. */
export function encrypt(value: unknown, memberId: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(memberId));
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function decrypt<T>(value: string, memberId: string): T {
  const b = Buffer.from(value, "base64");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)).setAAD(Buffer.from(memberId));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
}

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomToken = () => randomBytes(24).toString("base64url");
export const safeEqual = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

export const mac = (s: string) => {
  const secret = env("APP_SECRET");
  if (secret.length < 32) throw new Error("APP_SECRET must be at least 32 characters");
  return createHmac("sha256", secret).update(s).digest("base64url");
};
/** Signed, expiring value for cookies. `purpose` stops one kind of cookie being used as another. */
export function seal(purpose: string, data: unknown, seconds: number): string {
  const body = Buffer.from(JSON.stringify({ d: data, e: Date.now() + seconds * 1000 })).toString("base64url");
  return `${body}.${mac(`${purpose}.${body}`)}`;
}
export function unseal<T>(purpose: string, value: string | undefined): T | null {
  const [body, sig] = (value ?? "").split(".");
  if (!body || !sig || !safeEqual(sig, mac(`${purpose}.${body}`))) return null;
  const { d, e } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  return e > Date.now() ? (d as T) : null;
}
