"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const EVERY = 5 * 60_000;

/**
 * Checks the devices when the board opens, every five minutes while it is on screen, and when someone comes back to it.
 * The server skips anyone checked in the last ten minutes.
 */
export function Refresh({ updatedAt }: { updatedAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let running = false, last = 0;
    const check = async () => {
      setNow(Date.now());
      if (running || document.hidden || Date.now() - last < 60_000) return;
      running = true; last = Date.now(); setBusy(true);
      try {
        await fetch("/api/refresh", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
        });
        router.refresh();
      } catch { /* offline; the next tick tries again */ } finally { running = false; setBusy(false); setNow(Date.now()); }
    };
    check();
    const timer = setInterval(check, EVERY), clock = setInterval(() => setNow(Date.now()), 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); clearInterval(clock); document.removeEventListener("visibilitychange", check); };
  }, [router]);
  const mins = now && updatedAt ? Math.max(0, Math.floor((now - Date.parse(updatedAt)) / 60_000)) : null;
  const ago = mins == null ? "" : mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 2880 ? `${Math.floor(mins / 60)} h ago` : `${Math.floor(mins / 1440)} days ago`;
  return <span>{busy ? "Checking everyone’s devices…" : ago && `Devices checked ${ago}`}</span>;
}
