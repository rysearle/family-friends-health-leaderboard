"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Opening the board refreshes anyone whose numbers are over an hour old. */
export function Refresh({ stale }: { stale: boolean }) {
  const router = useRouter();
  const started = useRef(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!stale || started.current) return;
    started.current = true;
    setBusy(true);
    fetch("/api/refresh", { method: "POST" }).then(() => router.refresh()).catch(() => {}).finally(() => setBusy(false));
  }, [stale, router]);
  return <span role="status">{busy ? "Getting the latest…" : ""}</span>;
}
