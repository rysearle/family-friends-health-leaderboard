"use client";
import { useState } from "react";
import type { Look } from "@/lib/looks.ts";
import { Glyph } from "./glyph.tsx";

type Line = { id: string; name: string; look: Look; values: (number | null)[] };
const W = 340, H = 170, L = 34, R = 10, T = 10, B = 22;

function ceiling(max: number) {
  const step = max <= 8000 ? 2000 : max <= 20000 ? 5000 : max <= 40000 ? 10000 : 20000;
  return { top: Math.max(Math.ceil(max / step), 2) * step, step };
}

export function StepsChart({ lines, days, open }: { lines: Line[]; days: string[]; open: number }) {
  const latest = Math.max(0, ...lines.flatMap((l) => l.values.map((v, i) => (v == null ? 0 : i))));
  const [picked, pick] = useState<number | null>(null);
  const at = Math.min(picked ?? latest, 6);
  const { top, step } = ceiling(Math.max(1, ...lines.flatMap((l) => l.values.map((v) => v ?? 0))));
  const x = (i: number) => L + (i * (W - L - R)) / 6;
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const fromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    pick(Math.max(0, Math.min(latest, Math.round(((px - L) / (W - L - R)) * 6))));
  };
  return (
    <figure className="chart">
      <figcaption aria-live="polite">
        <b>{days[at]}{at >= open && " so far"}</b>
        <ul className="key">
          {lines.map((l) => <li key={l.id} data-person={l.look.colour}><Glyph n={l.look.shape} />{l.name} <strong>{l.values[at]?.toLocaleString("en") ?? "–"}</strong></li>)}
        </ul>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label="Steps by day" aria-valuemin={0} aria-valuemax={latest} aria-valuenow={at}
        aria-valuetext={`${days[at]}: ${lines.map((l) => `${l.name} ${l.values[at] ?? "no data"}`).join(", ")}`}
        onPointerDown={fromPointer} onPointerMove={fromPointer} onPointerLeave={(e) => e.pointerType === "mouse" && pick(null)}
        onKeyDown={(e) => {
          const move = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (move) { e.preventDefault(); pick(Math.max(0, Math.min(latest, at + move))); }
        }}>
        {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 3.5} textAnchor="end">{v ? `${v / 1000}K` : "0"}</text></g>
        ))}
        {days.map((d, i) => <text key={d} x={x(i)} y={H - 5} textAnchor="middle" className={i === at ? "on" : ""}>{d}</text>)}
        <line className="cross" x1={x(at)} x2={x(at)} y1={T} y2={H - B} />
        {lines.map((l) => (
          <g key={l.id} data-person={l.look.colour}>
            {l.values.slice(1).map((v, j) => {
              const from = l.values[j];
              if (v == null || from == null) return null; // a missing day is a gap, not a guess
              return <line key={j} className={j + 1 >= open ? "series partial" : "series"} x1={x(j)} y1={y(from)} x2={x(j + 1)} y2={y(v)} />;
            })}
            {l.values.map((v, i) => v != null && <circle key={i} className="dot" cx={x(i)} cy={y(v)} r={i === at ? 5 : 3.5} />)}
          </g>
        ))}
      </svg>
    </figure>
  );
}
