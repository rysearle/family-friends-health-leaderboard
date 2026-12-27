import Link from "next/link";
import { redirect } from "next/navigation";
import { Face } from "@/components/glyph.tsx";
import { ShareLink } from "@/components/share-link.tsx";
import { Submit } from "@/components/submit.tsx";
import { leave, newPodLink, removeFromPod, savePodName } from "@/lib/actions.ts";
import { appUrl } from "@/lib/env.ts";
import { boardOf, here } from "@/lib/here.ts";
import { looks } from "@/lib/looks.ts";
import { APP_NAME, MESSAGE } from "@/lib/messages.ts";
import { MAX_PEOPLE } from "@/lib/pods.ts";

export const dynamic = "force-dynamic";

/** The pod on screen: who is in it, and how to invite more. */
export default async function PodPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const at = await here();
  if (!at?.pod) redirect("/");
  const { pod, demo } = at, { people } = await boardOf(at, pod, 0), look = looks(people);
  const me = at.me?.id ?? "a", mine = pod.owner === me, message = MESSAGE[(await searchParams).m ?? ""];
  const which = <input type="hidden" name="pod" value={pod.id} />;
  return (
    <>
      <p><Link href="/">Back to the leaderboard</Link></p>
      <h1>{pod.name}</h1>
      {message && <p className="banner" role="status">{message}</p>}
      <section>
        <h2>Invite people</h2>
        {people.length >= MAX_PEOPLE ? <p>This pod is full. {MAX_PEOPLE} is the most it can hold.</p> : (
          <>
            <p className="note">Anyone with this link can join and see what everyone here shares, so only send it to people you’d want in.</p>
            <ShareLink link={`${demo ? "https://example.com" : appUrl()}/i/${pod.code}`} text={`Join ${pod.name} on ${APP_NAME}, a health and fitness leaderboard`} />
            {mine && <form action={newPodLink} className="after">{which}<Submit quiet confirm="The old link will stop working. Continue?">Make a new link</Submit></form>}
          </>
        )}
      </section>
      <section>
        <h2>People</h2>
        <ul className="table people">
          {people.map((p) => (
            <li key={p.id}>
              <Face {...look.get(p.id)} />
              <span className="who">{p.name}{p.id === me && " (you)"}<small>{p.id === pod.owner ? "Runs this pod" : p.provider ? "" : "No device connected"}</small></span>
              {mine && p.id !== me && <form action={removeFromPod}>{which}<input type="hidden" name="id" value={p.id} /><Submit quiet confirm={`Remove ${p.name} from ${pod.name}? The invite link changes too.`}>Remove</Submit></form>}
            </li>
          ))}
        </ul>
      </section>
      {mine && (
        <section>
          <h2>Pod name</h2>
          <form action={savePodName} className="stack">{which}<label><span className="sr">Pod name</span><input name="name" key={pod.name} defaultValue={pod.name} required maxLength={30} autoComplete="off" /></label><Submit busy="Saving…">Save name</Submit></form>
        </section>
      )}
      <section>
        <h2>Leave</h2>
        <p className="note">{people.length === 1 ? "You’re the only one here, so this deletes the pod." : `They won’t see your numbers any more.${mine ? " Whoever has been here longest will run the pod." : ""}`} Your device stays connected.</p>
        <form action={leave}>{which}<Submit quiet confirm={people.length === 1 ? `Delete ${pod.name}?` : `Leave ${pod.name}?`}>{people.length === 1 ? "Delete this pod" : "Leave this pod"}</Submit></form>
      </section>
    </>
  );
}
