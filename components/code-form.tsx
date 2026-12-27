"use client";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { requestCode, verifyCode } from "@/lib/actions.ts";
import { Submit } from "./submit.tsx";

const WAIT = 65; // a code can be asked for once a minute, plus a little for the email to be handed over

/** Six squares over one real input, so pasting and the phone's own code suggestion both work. */
function Squares() {
  const { pending } = useFormStatus();
  const [code, set] = useState("");
  const input = useRef<HTMLInputElement>(null), sent = useRef(false);
  useEffect(() => {
    if (sent.current && !pending) { set(""); input.current?.focus(); } // still here, so it was wrong
    sent.current = pending;
  }, [pending]);
  return (
    <label className="code">
      <span className="sr">6-digit code</span>
      <input ref={input} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="6 digits" required autoFocus value={code}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
          set(digits);
          if (digits.length === 6 && !pending) requestAnimationFrame(() => input.current?.form?.requestSubmit());
        }} />
      <span className="squares" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} className={i === code.length ? "next" : ""}>{code[i]}</i>)}</span>
    </label>
  );
}
export function CodeForm({ label }: { label: string }) {
  return <form action={verifyCode} className="stack"><Squares /><Submit busy="Checking…">{label}</Submit></form>;
}

export function SendAgain({ email, invite }: { email: string; invite?: string }) {
  const [left, set] = useState(WAIT);
  useEffect(() => {
    const t = setInterval(() => set((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <form action={async (f) => { set(WAIT); await requestCode(f); }}>
      <input type="hidden" name="email" value={email} /><input type="hidden" name="again" value="1" />{invite && <input type="hidden" name="invite" value={invite} />}
      <button className="link" disabled={left > 0}>{left > 0 ? `Send a new code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Send a new code"}</button>
    </form>
  );
}
