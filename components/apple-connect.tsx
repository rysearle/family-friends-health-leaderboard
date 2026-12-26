"use client";
import { useActionState, useState } from "react";
import { addAppleWorkouts, connectApple } from "@/lib/actions.ts";
import { APP_NAME } from "@/lib/messages.ts";
import { Submit } from "./submit.tsx";

/** Opens Health Auto Export with everything filled in. Their guide says to give datatype and format first. */
export function exportAppLink(url: string, key: string, kind: "stats" | "workouts" = "stats"): string {
  const q = {
    datatype: kind === "stats" ? "healthMetrics" : "workouts", format: "json", exportversion: "v2",
    name: kind === "stats" ? APP_NAME : `${APP_NAME} workouts`, url, headers: `Authorization,Bearer ${key}`,
    ...(kind === "stats"
      ? { metrics: "Step Count,Sleep Analysis,Heart Rate Variability,Resting Heart Rate", aggregatedata: "true", interval: "days", aggregatesleep: "true" }
      : { includeroutes: "false", includeworkoutmetadata: "false" }), // no maps or heart rate, only what is counted
    syncinterval: "hours", syncquantity: "1", notifyonupdate: "false", notifywhenrun: "false", enabled: "true",
  };
  return `com.HealthExport://automation?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}

/** For someone already sending their other stats. Their first key keeps working. */
export function AppleWorkouts({ url }: { url: string }) {
  const [key, action] = useActionState(addAppleWorkouts, null);
  return key ? (
    <div className="stack">
      <a className="primary button" href={exportAppLink(url, key, "workouts")}>Open Health Auto Export</a>
      <span>Check it over and save it, then use its manual upload to send workouts since Monday.</span>
    </div>
  ) : <form action={action}><Submit busy="Getting it ready…">Set up workouts</Submit></form>;
}

function Copy({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <label>{label}<input readOnly value={value} onFocus={(e) => e.target.select()} /></label>
      <button className="quiet" type="button" onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}

export function AppleConnect({ url, shortcut, again }: { url: string; shortcut: string | null; again?: boolean }) {
  const [key, action] = useActionState(connectApple, null), made = again || !!key;
  const make = (
    <form action={action}>
      <Submit quiet={made} busy="Making your key…" confirm={made ? "Your current key will stop working. Continue?" : undefined}>{made ? "Make a new key" : "Make my key"}</Submit>
    </form>
  );
  return (
    <div className="stack">
      <p>An app on your iPhone sends your steps, workouts, sleep, HRV and resting heart rate here.</p>
      <ol className="steps">
        <li>Install <a href="https://apps.apple.com/app/id1115567069" target="_blank" rel="noreferrer">Health Auto Export</a>, open it once and let it read Health. Sending data is a paid feature after a free trial.</li>
        <li>Come back here on the same iPhone and make your key.</li>
        <li>Tap “Set up daily stats”, check it over and save it. Then come back and do the same with “Set up workouts”. The app sends them separately.</li>
        <li>In the app, open each automation and use its manual upload to send the last 40 days, so you start with some history.</li>
      </ol>
      {!key && make}
      {key && (
        <>
          <a className="primary button" href={exportAppLink(url, key)}>Set up daily stats</a>
          <a className="primary button" href={exportAppLink(url, key, "workouts")}>Set up workouts</a>
          <details>
            <summary>Use a different app or a Shortcut</summary>
            <p className="note">Any app that posts Health data in the same format works, such as <a href="https://marrowhealthapp.com" target="_blank" rel="noreferrer">Marrow</a>, which is free. Give it this address, and add a header called Authorization.</p>
            <Copy label="Address" value={url} />
            <Copy label="Authorization header. Shown once, and works like a password." value={`Bearer ${key}`} />
            {shortcut && <p className="note">Or <a href={shortcut} target="_blank" rel="noreferrer">add the leaderboard shortcut</a>, and paste in the part after “Bearer”.</p>}
          </details>
          {make}
        </>
      )}
    </div>
  );
}
