import Link from "next/link";
import { Screen } from "@/components/screen.tsx";
import { Submit } from "@/components/submit.tsx";
import { stopEmails } from "@/lib/actions.ts";
import { isDemo } from "@/lib/env.ts";
import { readStopToken } from "@/lib/stop-email.ts";

export const dynamic = "force-dynamic";

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t, done } = await searchParams;
  const ok = !isDemo() && typeof t === "string" && !!readStopToken(t);
  return (
    <Screen>
      <div className="ask">
        <h1>{done ? "No more Monday emails" : ok ? "Stop the Monday email?" : "This link has expired"}</h1>
        <p>{done ? "You can turn them back on in settings. Login codes will still arrive when you ask for one." : ok ? "You’ll still get login codes when you ask for one." : "Log in and turn the email off in settings instead."}</p>
      </div>
      {!done && ok ? <form action={stopEmails} className="stack"><input type="hidden" name="t" value={t} /><Submit busy="Stopping…">Stop the emails</Submit></form>
        : <Link className="primary button" href="/">Go to the leaderboard</Link>}
    </Screen>
  );
}
