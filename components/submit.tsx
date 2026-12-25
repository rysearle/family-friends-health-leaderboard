"use client";
import { useFormStatus } from "react-dom";
export function Submit({ children, busy, quiet, confirm: ask }: { children: React.ReactNode; busy?: string; quiet?: boolean; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={quiet ? "quiet" : "primary"} disabled={pending} onClick={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }}>
      {pending && busy ? busy : children}
    </button>
  );
}
