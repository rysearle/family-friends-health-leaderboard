import { forgetEmail, requestCode } from "@/lib/actions.ts";
import { APP_NAME } from "@/lib/messages.ts";
import { CodeForm, SendAgain } from "./code-form.tsx";
import { Intro } from "./intro.tsx";
import { Back, Screen } from "./screen.tsx";
import { Submit } from "./submit.tsx";

const MESSAGE: Record<string, string> = {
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
        <Intro title={APP_NAME}>Steps, workouts and sleep. A new winner every week.</Intro>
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
  return (
    <Screen back={<form action={forgetEmail}><button className="round" aria-label="Use a different email"><Back /></button></form>}>
      <div className="ask">
        <h1>Check your email</h1>
        <p>If <b>{email}</b> is on the family list, a 6-digit code is on its way. It can take a minute, and may land in junk.</p>
      </div>
      {said && <p className="banner" role="status">{said}</p>}
      <CodeForm />
      <SendAgain email={email} />
    </Screen>
  );
}
