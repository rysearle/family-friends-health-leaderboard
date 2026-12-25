import Link from "next/link";
import { redirect } from "next/navigation";
import { Invite } from "@/components/invite.tsx";
import { Submit } from "@/components/submit.tsx";
import { adminSignIn, removeMember } from "@/lib/actions.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";
import { isAdmin } from "@/lib/session.ts";

export const dynamic = "force-dynamic";

export default async function Admin({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (isDemo()) redirect("/");
  if (!(await isAdmin())) {
    return (
      <>
        <h1>Set up the family</h1>
        {(await searchParams).m === "wrong" && <p className="banner" role="status">That isn’t the admin secret.</p>}
        <form action={adminSignIn} className="stack"><label>Admin secret<input name="secret" type="password" required autoComplete="off" /></label><Submit>Continue</Submit></form>
      </>
    );
  }
  const members = await db()`select m.id, m.name, c.provider, c.error from members m left join connections c on c.member_id = m.id order by m.created_at`;
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <h1>Family</h1>
      <section><h2>Add someone</h2><Invite label="Add and get their link" /></section>
      {members.map((m) => (
        <section key={m.id}>
          <h2>{m.name}</h2>
          <p className="note">{m.provider ? `${m.provider}${m.error === "reconnect" ? ", needs reconnecting" : ""}` : "Not connected"}</p>
          <div className="stack">
            <Invite id={m.id} label="Make a new link" />
            <form action={removeMember}><input type="hidden" name="id" value={m.id} /><Submit quiet confirm={`Remove ${m.name} and all their data?`}>Remove</Submit></form>
          </div>
        </section>
      ))}
    </>
  );
}
