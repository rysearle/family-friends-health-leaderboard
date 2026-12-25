"use client";
import { useActionState, useState } from "react";
import { connectApple } from "@/lib/actions.ts";
import { Submit } from "./submit.tsx";

/** Opens Health Auto Export with everything filled in. Their guide says to give datatype and format first. */
export function exportAppLink(url: string, key: string): string {
  const q = {
    datatype: "healthMetrics", format: "json", name: "Family leaderboard", url, headers: `Authorization,Bearer ${key}`,
    metrics: "Step Count,Sleep Analysis,Heart Rate Variability,Resting Heart Rate",
    aggregatedata: "true", interval: "days", aggregatesleep: "true", exportversion: "v2",
    syncinterval: "hours", syncquantity: "1", notifyonupdate: "false", notifywhenrun: "false", enabled: "true",
  };
  return `com.HealthExport://automation?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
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
  const [key, action] = useActionState(connectApple, null);
  return (
    <div className="stack">
      <p>An app on your iPhone sends your steps, sleep, HRV and resting heart rate here.</p>
      <ol className="steps">
        <li>Install <a href="https://apps.apple.com/app/id1115567069" target="_blank" rel="noreferrer">Health Auto Export</a>, open it once and let it read Health. Sending data is a paid feature after a free trial.</li>
        <li>Come back here on the same iPhone and make your key.</li>
        <li>Tap “Set it up in the app”, check it over and save it.</li>
        <li>In the app, open the new automation and run a manual export of the last 40 days, so you start with some history.</li>
      </ol>
      <form action={action}>
        <Submit quiet={again} busy="Making your key…" confirm={again ? "Your current key will stop working. Continue?" : undefined}>{again ? "Make a new key" : "Make my key"}</Submit>
      </form>
      {key && (
        <>
          <a className="primary button" href={exportAppLink(url, key)}>Set it up in the app</a>
          <details>
            <summary>Use a different app or a Shortcut</summary>
            <p className="note">Any app that posts Health data in the same format works, such as <a href="https://marrowhealthapp.com" target="_blank" rel="noreferrer">Marrow</a>, which is free. Give it this address, and add a header called Authorization.</p>
            <Copy label="Address" value={url} />
            <Copy label="Authorization header. Shown once, and works like a password." value={`Bearer ${key}`} />
            {shortcut && <p className="note">Or <a href={shortcut} target="_blank" rel="noreferrer">add the leaderboard shortcut</a>, and paste in the part after “Bearer”.</p>}
          </details>
        </>
      )}
    </div>
  );
}
