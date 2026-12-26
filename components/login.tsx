import { forgetEmail, requestCode, verifyCode } from "@/lib/actions.ts";
import { Submit } from "./submit.tsx";

const MESSAGE: Record<string, string> = {
  code: "That code didn’t work. Check it, or ask for a new one if it’s more than 10 minutes old.",
  email: "That doesn’t look like an email address.",
  expired: "That took too long. Ask for a new code.",
};
export function Login({ email, message }: { email: string | null; message?: string }) {
  const said = MESSAGE[message ?? ""];
  if (!email) {
    return (
      <>
        <h1>Family leaderboard</h1>
        <p>Enter your email and we’ll send you a code to log in.</p>
        {said && <p className="banner" role="status">{said}</p>}
        <form action={requestCode} className="stack">
          <label>Email<input name="email" type="email" required autoComplete="email" autoCapitalize="none" /></label>
          <Submit busy="Sending…">Send code</Submit>
        </form>
        <p className="note after">First time here? Open the invite link you were sent instead.</p>
      </>
    );
  }
  return (
    <>
      <h1>Check your email</h1>
      <p>If {email} is on the family list, a 6-digit code is on its way. It can take a minute, and may land in junk. If nothing comes, wait a minute, then start again.</p>
      {said && <p className="banner" role="status">{said}</p>}
      <form action={verifyCode} className="stack">
        <label>Code<input className="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} title="6 digits" required autoFocus /></label>
        <Submit busy="Checking…">Log in</Submit>
      </form>
      <form action={forgetEmail} className="stack"><Submit quiet>Start again</Submit></form>
    </>
  );
}
