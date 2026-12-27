"use client";
import { useState } from "react";
import { cheer } from "@/lib/actions.ts";
import { names } from "@/lib/format.ts";
import { CHEERS } from "@/lib/messages.ts";

/** `others` holds the names of everyone else who sent each one. Your own win shows what you got, without the buttons. */
export function Cheer({ pod, day, metric, title, others, mine, own }: { pod: string; day: string; metric: string; title: string; others: Record<string, string[]>; mine: string[]; own: boolean }) {
  const [sent, set] = useState(mine);
  const flip = (emoji: string, on: boolean) => set((s) => (on ? [...s.filter((x) => x !== emoji), emoji] : s.filter((x) => x !== emoji)));
  async function tap(emoji: string) {
    const on = !sent.includes(emoji);
    flip(emoji, on);
    if (!(await cheer(pod, day, metric, emoji, on).catch(() => false))) flip(emoji, !on);
  }
  const from = [...new Set(Object.values(others).flat()), ...(sent.length ? ["you"] : [])];
  if (own && !from.length) return null;
  return (
    <div className="cheer" role="group" aria-label={`Reactions to ${title}`}>
      {CHEERS.map(([emoji, label]) => {
        const n = (others[emoji]?.length ?? 0) + (sent.includes(emoji) ? 1 : 0);
        if (own) return n > 0 && <span key={emoji}><i role="img" aria-label={label}>{emoji}</i> {n}</span>;
        return <button key={emoji} type="button" aria-pressed={sent.includes(emoji)} aria-label={n ? `${label}, ${n}` : label} onClick={() => tap(emoji)}><i aria-hidden="true">{emoji}</i>{n > 0 && ` ${n}`}</button>;
      })}
      {from.length > 0 && <small>From {names(from)}</small>}
    </div>
  );
}
