import { env } from "./env.ts";

export const emailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.LOGIN_EMAIL_FROM);

/** `once` stops the same email going out twice if a request is repeated. */
export async function sendEmail({ once, ...mail }: { to: string; subject: string; text: string; html?: string; headers?: Record<string, string>; once?: string }) {
  const res = await fetch(`${process.env.RESEND_API_HOST ?? "https://api.resend.com"}/emails`, {
    method: "POST", signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json", ...(once && { "Idempotency-Key": once }) },
    body: JSON.stringify({ from: env("LOGIN_EMAIL_FROM"), ...mail, to: [mail.to] }),
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status}`);
}
