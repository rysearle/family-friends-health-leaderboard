"use client";
import { useEffect, useState } from "react";

/** The phone's own share sheet where there is one, with copying for everywhere else. */
export function ShareLink({ link, text }: { link: string; text: string }) {
  const [said, say] = useState(""), [sheet, set] = useState(false);
  useEffect(() => set(!!navigator.share), []);
  return (
    <div className="stack">
      <label><span className="sr">Invite link</span><input readOnly value={link} onFocus={(e) => e.target.select()} /></label>
      <div className="row">
        {sheet && <button type="button" className="primary" onClick={() => navigator.share({ text, url: link }).catch(() => {})}>Share link</button>}
        <button type="button" className={sheet ? "quiet" : "primary"} onClick={() => navigator.clipboard.writeText(link).then(() => say("Copied."), () => say("Select the link and copy it."))}>Copy link</button>
        <span role="status">{said}</span>
      </div>
    </div>
  );
}
