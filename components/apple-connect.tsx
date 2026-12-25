"use client";
import { useActionState, useState } from "react";
import { connectApple } from "@/lib/actions.ts";
import { Submit } from "./submit.tsx";

export function AppleConnect({ shortcut, again }: { shortcut: string | null; again?: boolean }) {
  const [key, action] = useActionState(connectApple, null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <form action={action}>
        <Submit quiet={again} busy="Making your key…" confirm={again ? "Your current key will stop working. Continue?" : undefined}>{again ? "Make a new key" : "Make my key"}</Submit>
      </form>
      {key && (
        <>
          <label>Your key. It is shown once, and works like a password.<input readOnly value={key} onFocus={(e) => e.target.select()} /></label>
          <button className="primary" type="button" onClick={() => navigator.clipboard.writeText(key).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy key"}</button>
        </>
      )}
      <ol className="steps">
        {shortcut
          ? <li>On your iPhone, <a href={shortcut} target="_blank" rel="noreferrer">add the leaderboard shortcut</a>. Paste your key when it asks.</li>
          : <li>Ask whoever set this up for the leaderboard shortcut, then paste your key into it.</li>}
        <li>Run it once and allow everything it asks for. It should say “Saved to the leaderboard”.</li>
        <li>To keep it going, open Shortcuts, then Automation, and add one for App. Pick an app you open a few times a day, choose Is Opened and Run Immediately, then pick the leaderboard shortcut.</li>
      </ol>
      <p className="note">Use an app rather than a time of day, because your iPhone locks its Health data whenever the screen is locked.</p>
    </div>
  );
}
