import type { Look } from "@/lib/looks.ts";
import { Glyph } from "./glyph.tsx";

/** The title and shapes sit in the grid's own squares. */
const SAMPLE: Look[] = [0, 1, 2].map((n) => ({ shape: n, colour: n }));
export function Intro({ title, looks = SAMPLE, children }: { title: string; looks?: Look[]; children: React.ReactNode }) {
  return (
    <>
      <header className="plate"><h1>{title}</h1><p>{children}</p></header>
      <div className="shapes" aria-hidden="true">{looks.slice(0, 3).map((l, i) => <span key={i} data-person={l.colour}><Glyph n={l.shape} /></span>)}</div>
    </>
  );
}
