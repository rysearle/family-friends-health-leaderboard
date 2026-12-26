import type { Look } from "@/lib/looks.ts";

/** One shape per person, so nobody has to be told apart by colour alone. */
const SHAPES = [
  // eight-point burst
  <path key="0" d="M12 1l1.9 6.5L19.8 4.2 16.5 10.100 23 12l-6.500 1.900 3.300 5.900-5.900-3.300L12 23l-1.900-6.500-5.900 3.300 3.300-5.900L1 12l6.500-1.900L4.200 4.200l5.900 3.300z" />,
  // four petals
  <path key="1" d="M12 12C5 12 2 9 2 6.500a4.500 4.500 0 0 1 4.500-4.500C9 2 12 5 12 12zm0 0c0-7 3-10 5.500-10A4.500 4.500 0 0 1 22 6.500C22 9 19 12 12 12zm0 0c7 0 10 3 10 5.500a4.500 4.500 0 0 1-4.500 4.500C15 22 12 19 12 12zm0 0c0 7-3 10-5.500 10A4.500 4.500 0 0 1 2 17.500C2 15 5 12 12 12z" />,
  // stacked half-moons
  <path key="2" d="M1.500 10.200a10.500 9 0 0 1 21 0zM1.500 13.800h21a10.500 9 0 0 1-21 0z" transform="rotate(-35 12 12)" />,
  // three peaks
  <path key="3" d="M12 2l5 9H7zM6.500 12.500l5 9h-10zM17.500 12.500l5 9h-10z" />,
  // split diamond
  <path key="4" d="M11 1.500V22.500L1.500 12zM13 1.500L22.500 12 13 22.500z" />,
  // ring and core
  <path key="5" fillRule="evenodd" d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z" />,
];
/** Without a number it's a plain ring, for someone who has left. */
export function Glyph({ n = 5 }: { n?: number }) {
  return <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">{SHAPES[n % SHAPES.length]}</svg>;
}
export function Face({ shape, colour, size }: Partial<Look> & { size?: "big" }) {
  return <span className={size === "big" ? "face big" : "face"} data-person={colour}><Glyph n={shape} /></span>;
}
