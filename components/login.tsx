import { forgetEmail, requestCode } from "@/lib/actions.ts";
import { APP_NAME, TAGLINE } from "@/lib/messages.ts";
import { CodeForm, SendAgain } from "./code-form.tsx";
import { Intro } from "./intro.tsx";
import { Back, Screen } from "./screen.tsx";
import { Submit } from "./submit.tsx";

export const MESSAGE: Record<string, string> = {
  code: "That code didn’t work. Check it, or ask for a new one if it’s more than 10 minutes old.",
  email: "That doesn’t look like an email address.",
  expired: "That took too long. Ask for a new code.",
  sent: "A new code is on its way. Only the newest one works.",
};
/** `ready` is false until email is set up, when invite links are the only way in. */
export function Login({ email, message, ready }: { email: string | null; message?: string; ready: boolean }) {
  const said = MESSAGE[message ?? ""];
  if (!email || !ready) {
    return (
      <Screen grid>
        <Intro title={APP_NAME}>{TAGLINE}</Intro>
        <div className="foot">
          {said && <p className="banner" role="status">{said}</p>}
          {ready ? (
            <form action={requestCode} className="stack">
              <label className="line">Email<input name="email" type="email" required autoComplete="email" autoCapitalize="none" placeholder="you@example.com" /></label>
              <Submit busy="Sending…">Send me a code</Submit>
            </form>
          ) : <p>Open your invite link to get in. If you have lost it, ask whoever set this up for a new one.</p>}
          {ready && <p className="note">First time here? Open the invite link you were sent.</p>}
        </div>
      </Screen>
    );
  }
  return <CheckEmail email={email} said={said}>If <b>{email}</b> is signed up, a 6-digit code is on its way.</CheckEmail>;
}
export function CheckEmail({ email, invite, said, children }: { email: string; invite?: string; said?: string; children: React.ReactNode }) {
  return (
    <Screen back={<form action={forgetEmail}><button className="round" aria-label="Use a different email"><Back /></button></form>}>
      <div className="ask">
        <h1>Check your email</h1>
        <p>{children} It can take a minute, and may land in junk.</p>
      </div>
      {said && <p className="banner" role="status">{said}</p>}
      <CodeForm label={invite ? "Join" : "Log in"} />
      <SendAgain email={email} invite={invite} />
    </Screen>
  );
}
