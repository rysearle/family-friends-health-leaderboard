"use client";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/messages.ts";

type Prompt = Event & { prompt(): Promise<unknown> };
type Stash = { installPrompt?: Prompt | null };
const DONE = "home-screen-done";

const Share = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M8.5 10.5H6V21h12V10.5h-2.5" /></svg>;
const More = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3" /></svg>;
const Add = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></svg>;

/** Other iPhone browsers add their own name to Safari's, and browsers inside apps leave out "Version" or "Safari". */
const isSafari = (ua: string) => /iPhone|iPod/.test(ua) && /Version\/\S+ .*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPR\/|GSA\/|DuckDuckGo|Ddg\/|YaBrowser|FBAN|FBAV|Instagram|Line\//.test(ua);

/** iPhones only allow this by hand, so Safari gets the steps. Android gets a button. Nobody else sees it. */
export function HomeScreen() {
  const [kind, set] = useState<"steps" | "button" | null>(null);
  useEffect(() => {
    const look = () => {
      let done = false;
      try { done = !!localStorage.getItem(DONE); } catch { /* storage is off, so it shows each time */ }
      const opened = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (done || opened) return set(null);
      set(isSafari(navigator.userAgent) ? "steps" : /Android/.test(navigator.userAgent) && (window as Stash).installPrompt ? "button" : null);
    };
    look();
    addEventListener("installready", look);
    addEventListener("appinstalled", close);
    return () => { removeEventListener("installready", look); removeEventListener("appinstalled", close); };
  }, []);
  function close() {
    try { localStorage.setItem(DONE, "1"); } catch { /* nothing to remember it with */ }
    set(null);
  }
  async function install() {
    const stash = window as Stash, p = stash.installPrompt;
    stash.installPrompt = null; // each prompt works once
    set(null);
    await p?.prompt();
  }
  if (!kind) return null;
  return (
    <section className="home-screen" aria-labelledby="home-screen">
      <img src="/icon-192.png" alt="" width={56} height={56} />
      <h2 id="home-screen">Put {APP_NAME} on your Home Screen</h2>
      {kind === "steps" ? (
        <ol>
          <li><i><Share /></i><span>Tap <b>Share</b>. If you can’t see it, tap <span className="more"><More /><span className="sr">the three dots</span></span> first.</span></li>
          <li><i><Add /></i><span>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</span></li>
        </ol>
      ) : <p>It opens like any other app.</p>}
      {kind === "steps" && <p className="note">You may need to log in once more the first time you open it.</p>}
      <div>
        {kind === "button" && <button className="primary" onClick={install}>Install</button>}
        <button className="quiet" onClick={close}>{kind === "steps" ? "Got it" : "No thanks"}</button>
      </div>
    </section>
  );
}
