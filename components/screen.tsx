const Back = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;
export { Back };

/** A full-height page that asks one thing at a time, for logging in and joining. `grid` draws the lines behind it. */
export function Screen({ grid, back, step, steps, children }: { grid?: boolean; back?: React.ReactNode; step?: number; steps?: number; children: React.ReactNode }) {
  return (
    <div className={grid ? "screen grid-lines" : "screen"}>
      {(back || steps) && (
        <div className="topbar">
          <span>{back}</span>
          {steps && <ol className="progress" role="img" aria-label={`Step ${step} of ${steps}`}>{Array.from({ length: steps }, (_, i) => <li key={i} className={i < step! ? "done" : ""} />)}</ol>}
        </div>
      )}
      {children}
    </div>
  );
}
