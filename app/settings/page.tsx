import Link from "next/link";
import { redirect } from "next/navigation";
import { AppleConnect, AppleWorkouts } from "@/components/apple-connect.tsx";
import { appleSetup, DeviceConnect } from "@/components/device-connect.tsx";
import { LookFields, type Everyone } from "@/components/look-fields.tsx";
import { ShareFields } from "@/components/share-fields.tsx";
import { Submit } from "@/components/submit.tsx";
import { disconnect, logOut, saveEmails, saveProfile, saveSharing, startOAuth } from "@/lib/actions.ts";
import { db } from "@/lib/db.ts";
import { emailReady } from "@/lib/email.ts";
import { isDemo } from "@/lib/env.ts";
import { APP_NAME, MESSAGE, PROVIDER_NAME } from "@/lib/messages.ts";
import { currentMember } from "@/lib/session.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function minutesAgo(d: Date): string {
  const m = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60_000));
  const say = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"} ago`;
  return m < 1 ? "just now" : m < 60 ? say(m, "minute") : m < 2880 ? say(Math.floor(m / 60), "hour") : say(Math.floor(m / 1440), "day");
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (isDemo()) redirect("/");
  const m = await currentMember();
  if (!m) redirect("/");
  const [c] = await db()`select provider, error, last_synced_at from connections where member_id = ${m.id}`;
  const [w] = await db()`select 1 from daily where member_id = ${m.id} and workout_minutes is not null limit 1`;
  const everyone = await db()<Everyone>`select * from members order by created_at`;
  const message = MESSAGE[(await searchParams).m ?? ""];
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <h1>{m.name}</h1>
      {message && <p className="banner" role="status">{message}</p>}
      <section>
        <h2>Your device</h2>
        {c && (
          <>
            {c.provider !== "apple" ? <p>{PROVIDER_NAME[c.provider]} is connected.</p>
              : c.last_synced_at ? <p>Apple Health is connected. Your iPhone last sent data {minutesAgo(c.last_synced_at)}.</p>
              : <p>Your key is ready. Nothing has arrived from your iPhone yet.</p>}
            {c.provider === "apple" && <details open={!c.last_synced_at}><summary>iPhone setup</summary><AppleConnect {...appleSetup()} again /></details>}
            {!w && c.last_synced_at && !c.error && c.provider === "apple" && <div className="banner"><p>Workouts count now. They need a second automation in Health Auto Export.</p><AppleWorkouts url={appleSetup().url} /></div>}
            {!w && c.last_synced_at && !c.error && (c.provider === "whoop" || c.provider === "oura") && (
              <div className="banner stack">
                <span>Workouts count now, and {PROVIDER_NAME[c.provider]} needs your permission to share them. Your history stays.</span>
                <form action={startOAuth}><input type="hidden" name="provider" value={c.provider} /><Submit busy="Opening…">Allow workouts</Submit></form>
              </div>
            )}
            {c.error === "reconnect" && <p className="banner">{c.provider === "garmin" ? "Garmin no longer accepts your key. Keys expire, so make a new one and paste it below." : `${PROVIDER_NAME[c.provider]} signed this app out. Connect again below.`}</p>}
            <form action={disconnect}><Submit quiet busy="Disconnecting…" confirm="This deletes your numbers from this app. Points from weeks that have settled stay. Continue?">Disconnect and delete my data</Submit></form>
          </>
        )}
        {(!c || c.error === "reconnect") && (
          <DeviceConnect only={c?.provider} />
        )}
      </section>
      <section>
        <h2>Your profile</h2>
        <p className="note"><Link href={`/person/${m.id}`}>See your page</Link></p>
        <form action={saveProfile} className="stack look">
          <LookFields me={m.id} name={m.name} everyone={everyone} />
          <Submit busy="Saving…">Save profile</Submit>
        </form>
      </section>
      <section>
        <h2>What your pod can see</h2>
        <p className="note">Family and friends in your pod see what you turn on. Anything you leave off isn’t scored from now on. Points from settled weeks stay.</p>
        <form action={saveSharing} className="stack">
          <ShareFields member={m} />
          <Submit busy="Saving…">Save</Submit>
        </form>
      </section>
      {m.email && m.weekly_email != null && emailReady() && (
        <section>
          <h2>Monday email</h2>
          <form action={saveEmails} className="stack">
            <label className="check"><input type="checkbox" name="weekly" defaultChecked={m.weekly_email} /><span>Email me last week’s result</span></label>
            <Submit busy="Saving…">Save</Submit>
          </form>
        </section>
      )}
      <section>
        <h2>Logging in</h2>
        <p>{m.email ? `To use another device, open ${APP_NAME} there and ask for a code at ${m.email}.` : "To use another device, open your invite link there."}</p>
        <form action={logOut}><Submit quiet confirm={m.email ? undefined : "You’ll need your invite link to get back in. Log out?"}>Log out on this device</Submit></form>
      </section>
    </>
  );
}
