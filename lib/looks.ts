export type Look = { shape: number; colour: number };
export type Picks = { id: string; shape?: number | null; colour?: number | null };
export type Everyone = (Picks & { name: string })[];

export const SHAPE_NAMES = ["Burst", "Petals", "Half-moons", "Peaks", "Diamond", "Ring"];
export const COLOUR_NAMES = ["Pink", "Gold", "Blue", "Green", "Violet", "Orange"];
const N = SHAPE_NAMES.length; // as many shapes as colours

const valid = (n: number | null | undefined): n is number => Number.isInteger(n) && n! >= 0 && n! < N;
const count = (all: Look[], k: keyof Look, n: number) => all.filter((l) => l[k] === n).length;

/** What everyone looks like. A pick stands, and anyone who hasn't picked gets whatever keeps them easiest to tell apart.
 * Two people who picked the same colour in different pods can meet in a third. There, the one who joined later is given another. Expects people in the order they joined. */
export function looks(people: Picks[]): Map<string, Look> {
  const out = new Map<string, Look>();
  const usual = new Map(people.map((p, i) => [p.id, i % N]));
  const waiting: Picks[] = [], clash: Picks[] = [];
  const spare = new Set(people.map((p) => p.colour).filter(valid)).size < N;
  for (const p of people) {
    if (!valid(p.shape) || !valid(p.colour)) waiting.push(p);
    else if ([...out.values()].some((l) => l.colour === p.colour && (spare || l.shape === p.shape))) clash.push(p);
    else out.set(p.id, { shape: p.shape, colour: p.colour });
  }
  // Those whose usual look is still free keep it, so one person's pick moves as few others as possible.
  const moved = waiting.filter((p) => {
    const n = usual.get(p.id)!, all = [...out.values()];
    if (count(all, "shape", n) || count(all, "colour", n)) return true;
    out.set(p.id, { shape: n, colour: n });
    return false;
  });
  for (const p of [...clash, ...moved]) {
    const all = [...out.values()], n = usual.get(p.id)!, own = valid(p.shape) && valid(p.colour) ? p.shape : null;
    let best: { look: Look; cost: number } | null = null;
    for (let i = 0; i < N * N; i++) {
      const look = { shape: (n + Math.floor(i / N)) % N, colour: (n + i) % N };
      const same = all.filter((l) => l.shape === look.shape && l.colour === look.colour).length;
      const cost = same * 10_000 + count(all, "colour", look.colour) * 100 + count(all, "shape", look.shape) + (own != null && look.shape !== own ? 50 : 0);
      if (!best || cost < best.cost) best = { look, cost };
    }
    out.set(p.id, best!.look);
  }
  return out;
}

/** Shapes and colours other people have picked. Once every one is gone they can be shared, so nobody is ever stuck. */
export function taken(others: Picks[]): Record<keyof Look, Set<number>> {
  const of = (k: keyof Look) => {
    const s = new Set(others.map((p) => p[k]).filter(valid));
    return s.size === N ? new Set<number>() : s;
  };
  return { shape: of("shape"), colour: of("colour") };
}
export function canPick(look: Look, others: Picks[]): boolean {
  const t = taken(others);
  return valid(look.shape) && valid(look.colour) && !t.shape.has(look.shape) && !t.colour.has(look.colour)
    && !others.some((p) => p.shape === look.shape && p.colour === look.colour);
}
