"use client";
import { useActionState } from "react";
import { createInvite } from "@/lib/actions.ts";
import { Submit } from "./submit.tsx";

export function Invite({ id, label }: { id?: string; label: string }) {
  const [made, action] = useActionState(createInvite, null);
  return (
    <form action={action} className="stack">
      {id ? <input type="hidden" name="id" value={id} /> : <label>Name<input name="name" required maxLength={40} autoComplete="off" /></label>}
      <Submit quiet={!!id} confirm={id ? "This signs them out and cancels their old link. Continue?" : undefined}>{label}</Submit>
      {made && <label>Send this link to {made.name}. It is shown once.<input readOnly value={made.link} onFocus={(e) => e.target.select()} /></label>}
    </form>
  );
}
