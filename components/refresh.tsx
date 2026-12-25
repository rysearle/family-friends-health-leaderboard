"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const EVERY = 5 * 60_000;
const TRIGGER = 72; // how far to pull, after resistance
const LIMIT = 110;

/**
 * Keeps the board current: when it opens, when someone comes back to it, every five minutes while it is on screen,
 * and when they pull down. Saved numbers show straight away, then update as each device answers.
 */
export function Refresh({ updatedAt }: { updatedAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pulled, setPulled] = useState(0);
  const [held, setHeld] = useState(false); // spinner stays down after a pull
  const [now, setNow] = useState<number | null>(null);
  const run = useRef<(pull: boolean) => void>(() => {});

  useEffect(() => {
    let current: AbortController | null = null, last = 0;
    const stop = () => { current?.abort(); current = null; setBusy(false); setHeld(false); };

    const check = async (pull: boolean) => {
      if (document.hidden) return;
      if (!pull && (current || Date.now() - last < 5_000)) return; // several events can fire on one return
      current?.abort();
      const mine = (current = new AbortController());
      last = Date.now();
      setNow(last); setBusy(true); setHeld(pull);
      router.refresh();
      const showing = setInterval(() => router.refresh(), 3_000);
      const giveUp = setTimeout(() => mine.abort(), 60_000);
      try {
        await fetch("/api/refresh", {
          method: "POST", signal: mine.signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pull, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
        });
      } catch { /* offline, or left mid-check; the next one tries again */ } finally {
        clearInterval(showing); clearTimeout(giveUp);
        if (current === mine) { router.refresh(); setNow(Date.now()); stop(); }
      }
    };
    run.current = check;
    // Phones freeze a request when the app goes to the background, so drop it and start fresh on return.
    const seen = () => (document.hidden ? stop() : check(false));
    const shown = () => check(false);
    check(false);
    const timer = setInterval(() => check(false), EVERY), clock = setInterval(() => setNow(Date.now()), 30_000);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pageshow", shown);
    window.addEventListener("online", shown);
    return () => {
      current?.abort(); current = null; clearInterval(timer); clearInterval(clock);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("pageshow", shown); window.removeEventListener("online", shown);
    };
  }, [router]);

  useEffect(() => {
    let x = 0, y = 0, at = 0, state: "idle" | "maybe" | "pulling" = "idle";
    const start = (e: TouchEvent) => {
      state = e.touches.length === 1 && window.scrollY <= 0 ? "maybe" : "idle";
      x = e.touches[0]!.clientX; y = e.touches[0]!.clientY; at = 0;
    };
    const move = (e: TouchEvent) => {
      if (state === "idle") return;
      const dx = e.touches[0]!.clientX - x, dy = e.touches[0]!.clientY - y;
      if (state === "maybe") {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        state = dy > Math.abs(dx) && window.scrollY <= 0 ? "pulling" : "idle"; // sideways or up is something else
        if (state === "idle") return;
      }
      e.preventDefault();
      at = Math.max(0, Math.min(LIMIT, (dy - 8) * 0.5));
      setPulled(at);
    };
    const end = () => {
      if (state === "pulling" && at >= TRIGGER) run.current(true);
      state = "idle"; setPulled(0);
    };
    const cancel = () => { state = "idle"; setPulled(0); };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", cancel);
    return () => {
      document.removeEventListener("touchstart", start); document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end); document.removeEventListener("touchcancel", cancel);
    };
  }, []);

  const mins = now && updatedAt ? Math.max(0, Math.floor((now - Date.parse(updatedAt)) / 60_000)) : null;
  const ago = mins == null ? "" : mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 2880 ? `${Math.floor(mins / 60)} h ago` : `${Math.floor(mins / 1440)} days ago`;
  const y = pulled || (held && busy ? 64 : 0);
  return (
    <>
      <span className={`pull${pulled ? " dragging" : ""}${held && busy && !pulled ? " spinning" : ""}`} aria-hidden="true"
        style={{ transform: `translate(-50%, ${y}px)`, opacity: Math.min(1, y / 40) }}>
        <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="13" pathLength={1} strokeDasharray={`${pulled ? Math.min(1, pulled / TRIGGER) : 0.7} 1`} /></svg>
      </span>
      <span role="status">{busy ? "Checking everyone’s devices…" : ago && `Devices checked ${ago}`}</span>
    </>
  );
}
