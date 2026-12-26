import { COLOUR_NAMES, looks, SHAPE_NAMES, taken, type Picks } from "@/lib/looks.ts";
import { Glyph } from "./glyph.tsx";

export type Everyone = (Picks & { name: string })[];
/** Name, shape and colour. Goes inside a form with the class "look", which colours the shapes to match. */
export function LookFields({ me, name, everyone, preview }: { me: string; name: string; everyone: Everyone; preview?: boolean }) {
  const others = everyone.filter((o) => o.id !== me), gone = taken(others), look = looks(everyone).get(me)!;
  return (
    <>
      {preview && <span className="face preview" aria-hidden="true">{SHAPE_NAMES.map((s, n) => <Glyph key={s} n={n} />)}</span>}
      <label className={preview ? "line" : undefined}>Name<input name="name" defaultValue={name} required maxLength={40} autoComplete="nickname" /></label>
      {([["shape", "Shape", SHAPE_NAMES], ["colour", "Colour", COLOUR_NAMES]] as const).map(([k, title, options]) => (
        <fieldset key={k}>
          <legend>{title}</legend>
          {options.map((label, n) => {
            const who = gone[k].has(n) ? others.filter((o) => o[k] === n).map((o) => o.name).join(" and ") : null;
            return (
              <label key={label} className="pick" title={who ? `${who} has this` : label} data-person={k === "colour" ? n : undefined}>
                <input type="radio" name={k} value={n} defaultChecked={look[k] === n} disabled={!!who} required />
                {k === "shape" ? <Glyph n={n} /> : <i />}
                <span className="sr">{label}{who && `, taken by ${who}`}</span>
              </label>
            );
          })}
        </fieldset>
      ))}
      {(gone.shape.size > 0 || gone.colour.size > 0) && <p className="note">Faded ones are taken.</p>}
    </>
  );
}
