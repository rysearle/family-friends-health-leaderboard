import Link from "next/link";
import { redirect } from "next/navigation";
import { Invite } from "@/components/invite.tsx";
import { Submit } from "@/components/submit.tsx";
import { adminSignIn, removeMember, saveEmail } from "@/lib/actions.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";
import { firstPod } from "@/lib/pods.ts";
import { isAdmin } from "@/lib/session.ts";

export const dynamic = "force-dynamic";

const MESSAGE: Record<string, string> = {
  email: "That doesn’t look like an email address.", taken: "Someone else already has that email.", saved: "Saved.",
};

export default async function Admin({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (isDemo()) redirect("/");
  if (!(await isAdmin())) {
    return (
      <>
        <h1>Admin</h1>
        {(await searchParams).m === "wrong" && <p className="banner" role="status">That isn’t the admin secret.</p>}
        <form action={adminSignIn} className="stack"><label>Admin secret<input name="secret" type="password" required autoComplete="off" /></label><Submit>Continue</Submit></form>
      </>
    );
  }
  const message = MESSAGE[(await searchParams).m ?? ""];
  const members = await db()`select m.id, m.name, m.email, c.provider, c.error,
    (select string_agg(p.name, ', ' order by pm.joined_at) from pod_members pm join pods p on p.id = pm.pod_id where pm.member_id = m.id) as pods from members m left join connections c on c.member_id = m.id order by m.created_at`;
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <h1>Everyone</h1>
      {message && <p className="banner" role="status">{message}</p>}
      <section><h2>Add someone to {(await firstPod()).name}</h2><p className="note">The link this makes logs them in, so it’s only for them. To invite several people, use the pod’s own link.</p><Invite label="Add and get their link" /></section>
      {members.map((m) => (
        <section key={m.id}>
          <h2>{m.name}</h2>
          <p className="note">{m.provider ? `${m.provider}${m.error === "reconnect" ? ", needs reconnecting" : ""}` : "Not connected"}. {m.pods ?? "Not in a pod"}</p>
          <div className="stack">
            <form action={saveEmail} className="stack">
              <input type="hidden" name="id" value={m.id} />
              <label>Login email<input key={m.email} name="email" type="email" defaultValue={m.email ?? ""} autoComplete="off" autoCapitalize="none" /></label>
              <Submit busy="Saving…">Save email</Submit>
            </form>
            <Invite id={m.id} label="Make a new link" />
            <form action={removeMember}><input type="hidden" name="id" value={m.id} /><Submit quiet confirm={`Remove ${m.name} and all their data?`}>Remove</Submit></form>
          </div>
        </section>
      ))}
    </>
  );
}
