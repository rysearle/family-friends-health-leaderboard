import Link from "next/link";
import { redirect } from "next/navigation";
import { AppleConnect } from "@/components/apple-connect.tsx";
import { appleSetup, DeviceConnect } from "@/components/device-connect.tsx";
import { Intro } from "@/components/intro.tsx";
import { LookFields, type Everyone } from "@/components/look-fields.tsx";
import { Back, Screen } from "@/components/screen.tsx";
import { ShareFields } from "@/components/share-fields.tsx";
import { Submit } from "@/components/submit.tsx";
import { saveProfile, saveSharing } from "@/lib/actions.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";
import { looks } from "@/lib/looks.ts";
import { MESSAGE, PROVIDER_NAME } from "@/lib/messages.ts";
import { currentMember } from "@/lib/session.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // connecting Garmin reads the last 40 days before it answers

const BackTo = ({ step }: { step: string }) => <Link className="round" href={`/welcome?step=${step}`} aria-label="Back"><Back /></Link>;

/** Joining, in three steps. Everything here can be changed later in settings. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ step?: string; m?: string }> }) {
  if (isDemo()) redirect("/");
  const me = await currentMember();
  if (!me) redirect("/");
  const { step, m } = await searchParams;
  const said = MESSAGE[m ?? ""] && <p className="banner" role="status">{MESSAGE[m ?? ""]}</p>;
  const from = <input type="hidden" name="from" value="welcome" />;

  const everyone = await db()<Everyone>`select * from members order by created_at`;

  if (step === "share") {
    return (
      <Screen step={2} steps={3} back={<BackTo step="look" />}>
        <div className="ask"><h1>What can your pod see?</h1><p>Family and friends in your pod see what you turn on. Anything you leave off isn’t scored.</p></div>
        <form action={saveSharing} className="fill">
          {from}
          <div className="shares"><ShareFields member={me} /></div>
          <div className="foot"><Submit busy="Saving…">Continue</Submit></div>
        </form>
      </Screen>
    );
  }
  if (step === "device") {
    const [c] = await db()`select provider, last_synced_at from connections where member_id = ${me.id}`;
    const waiting = c?.provider === "apple" && !c.last_synced_at;
    if (c && !waiting) {
      const all = looks(everyone);
      return (
        <Screen grid>
          <Intro title="You’re in" looks={[all.get(me.id)!, ...everyone.filter((p) => p.id !== me.id).map((p) => all.get(p.id)!)]}>
            {m === "nosync" ? MESSAGE.nosync : `${PROVIDER_NAME[c.provider]} is connected. Win a day and you’ll see your colour on the board.`}
          </Intro>
          <div className="foot"><Link className="primary button" href="/">See the leaderboard</Link></div>
        </Screen>
      );
    }
    return (
      <Screen step={3} steps={3} back={<BackTo step="share" />}>
        <div className="ask">
          <h1>{c ? "Finish on your iPhone" : "Connect your device"}</h1>
          <p>{c ? "Your key is ready, but nothing has arrived yet." : "Your numbers come from the watch or ring you already wear."}</p>
        </div>
        {said}
        {c ? <AppleConnect {...appleSetup()} again /> : <DeviceConnect joining />}
        <div className="foot"><Link className="link" href="/">{c ? "Go to the leaderboard" : "Do this later"}</Link></div>
      </Screen>
    );
  }
  return (
    <Screen step={1} steps={3}>
      <div className="ask"><h1>Pick your look</h1><p>This is you on the board.</p></div>
      {said}
      <form action={saveProfile} className="fill look">
        {from}
        <div className="stack"><LookFields me={me.id} name={me.name} everyone={everyone} preview /></div>
        <div className="foot"><Submit busy="Saving…">Continue</Submit></div>
      </form>
    </Screen>
  );
}
