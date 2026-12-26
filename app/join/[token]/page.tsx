import Link from "next/link";
import { Intro } from "@/components/intro.tsx";
import { Screen } from "@/components/screen.tsx";
import { Submit } from "@/components/submit.tsx";
import { Timezone } from "@/components/timezone.tsx";
import { join } from "@/lib/actions.ts";
import { hash } from "@/lib/crypto.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";
import { APP_NAME } from "@/lib/messages.ts";

export const dynamic = "force-dynamic";

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [m] = isDemo() ? [] : await db()`select name from members where invite_hash = ${hash(token)}`;
  if (!m) {
    return (
      <Screen grid>
        <Intro title="This link doesn’t work">It may have been replaced. Ask for a new one, or log in if you’ve been here before.</Intro>
        <div className="foot"><Link className="primary button" href="/">Go to login</Link></div>
      </Screen>
    );
  }
  return (
    <Screen grid>
      <Intro title={`Hi ${m.name}`}>You’re invited to the {APP_NAME.toLowerCase()}. Steps, workouts and sleep, with a new winner every week.</Intro>
      <div className="foot">
        <form action={join} className="stack"><input type="hidden" name="token" value={token} /><Timezone /><Submit busy="Opening…">Join as {m.name}</Submit></form>
        <p className="note">This link logs you in, so keep it to yourself.</p>
      </div>
    </Screen>
  );
}
