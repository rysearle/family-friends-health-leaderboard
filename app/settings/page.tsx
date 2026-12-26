import Link from "next/link";
import { redirect } from "next/navigation";
import { AppleConnect, AppleWorkouts } from "@/components/apple-connect.tsx";
import { Submit } from "@/components/submit.tsx";
import { connectGarmin, disconnect, logOut, saveSharing, startOAuth } from "@/lib/actions.ts";
import { db } from "@/lib/db.ts";
import { appUrl, isDemo } from "@/lib/env.ts";
import { currentMember } from "@/lib/session.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MESSAGE: Record<string, string> = {
  connected: "Connected. Your last 40 days are in.",
  nosync: "Connected, but your data hasn’t come through yet. It will be tried again automatically.",
  badkey: "Garmin didn’t accept that key. Copy it again, or make a new one.",
  garmindown: "Garmin isn’t answering. Try again in a few minutes.",
  expired: "That sign-in took too long. Please connect again.",
  declined: "You didn’t finish connecting, so nothing was shared.",
  failed: "The sign-in didn’t go through. Please connect again.",
  disconnected: "Disconnected. Your data has been deleted from this app.",
  saved: "Saved.",
};
const NAME: Record<string, string> = { whoop: "Whoop", oura: "Oura", garmin: "Garmin", apple: "Apple Health" };
const SHARE = [["steps", "Steps and workouts"], ["sleep", "Sleep"], ["hrv", "HRV"], ["rhr", "Resting heart rate"]] as const;

function minutesAgo(d: Date): string {
  const m = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60_000));
  const say = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"} ago`;
  return m < 1 ? "just now" : m < 60 ? say(m, "minute") : m < 2880 ? say(Math.floor(m / 60), "hour") : say(Math.floor(m / 1440), "day");
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (isDemo()) redirect("/");
  const shortcut = process.env.APPLE_SHORTCUT_URL?.startsWith("https://www.icloud.com/shortcuts/") ? process.env.APPLE_SHORTCUT_URL : null;
  const uploadUrl = `${appUrl()}/api/apple`;
  const m = await currentMember();
  if (!m) redirect("/");
  const [c] = await db()`select provider, error, last_synced_at from connections where member_id = ${m.id}`;
  const [w] = await db()`select 1 from daily where member_id = ${m.id} and workout_minutes is not null limit 1`;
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
            {c.provider !== "apple" ? <p>{NAME[c.provider]} is connected.</p>
              : c.last_synced_at ? <p>Apple Health is connected. Your iPhone last sent data {minutesAgo(c.last_synced_at)}.</p>
              : <p>Your key is ready. Nothing has arrived from your iPhone yet.</p>}
            {c.provider === "apple" && <details open={!c.last_synced_at}><summary>iPhone setup</summary><AppleConnect url={uploadUrl} shortcut={shortcut} again /></details>}
            {!w && c.last_synced_at && !c.error && c.provider === "apple" && <div className="banner"><p>Workouts count now. They need a second automation in Health Auto Export.</p><AppleWorkouts url={uploadUrl} /></div>}
            {!w && c.last_synced_at && !c.error && (c.provider === "whoop" || c.provider === "oura") && (
              <div className="banner stack">
                <span>Workouts count now, and {NAME[c.provider]} needs your permission to share them. Your history stays.</span>
                <form action={startOAuth}><input type="hidden" name="provider" value={c.provider} /><Submit busy="Opening…">Allow workouts</Submit></form>
              </div>
            )}
            {c.error === "reconnect" && <p className="banner">{c.provider === "garmin" ? "Garmin no longer accepts your key. Keys expire, so make a new one and paste it below." : `${NAME[c.provider]} signed this app out. Connect again below.`}</p>}
            <form action={disconnect}><Submit quiet busy="Disconnecting…" confirm="This deletes your data from this app. Continue?">Disconnect and delete my data</Submit></form>
          </>
        )}
        {(!c || c.error === "reconnect") && (
          <div className="stack">
            {(["whoop", "oura"] as const).filter((p) => !c || c.provider === p).map((p) => (
              <form key={p} action={startOAuth}><input type="hidden" name="provider" value={p} /><Submit busy="Opening…">Connect {NAME[p]}</Submit></form>
            ))}
            {(!c || c.provider === "garmin") && (
              <details open={c?.provider === "garmin"}>
                <summary>Connect Garmin</summary>
                <ol className="steps">
                  <li>Open <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer">Personal API Key</a> in Garmin Connect.</li>
                  <li>Create a key that lasts one year, then copy it. Garmin shows it once.</li>
                  <li>Paste it here. It can only read your data, and you can delete it in Garmin at any time.</li>
                </ol>
                <form action={connectGarmin} className="stack">
                  <label>Garmin key<input name="key" type="password" required autoComplete="off" /></label>
                  <Submit busy="Checking the key…">Connect Garmin</Submit>
                </form>
              </details>
            )}
            {!c && <details><summary>Connect iPhone or Apple Watch</summary><AppleConnect url={uploadUrl} shortcut={shortcut} /></details>}
          </div>
        )}
      </section>
      <section>
        <h2>What the family can see</h2>
        <form action={saveSharing} className="stack">
          {SHARE.map(([k, label]) => <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={m[`share_${k}`]} />{label}</label>)}
          <Submit busy="Saving…">Save</Submit>
        </form>
      </section>
      <section>
        <h2>Logging in</h2>
        <p>{m.email ? `To use another device, open the leaderboard there and ask for a code at ${m.email}.` : "To use another device, open your invite link there."}</p>
        <form action={logOut}><Submit quiet confirm={m.email ? undefined : "You’ll need your invite link to get back in. Log out?"}>Log out on this device</Submit></form>
      </section>
    </>
  );
}
