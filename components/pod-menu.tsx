import Link from "next/link";
import { logOut, switchPod } from "@/lib/actions.ts";
import type { Pod } from "@/lib/pods.ts";
import { Intro } from "./intro.tsx";
import { Screen } from "./screen.tsx";

/** The pod's name at the top of the board. Opens to switch, invite or start another. */
export function PodMenu({ pods, pod }: { pods: Pod[]; pod: Pod }) {
  return (
    <details className="pods" key={pod.id}>
      <summary><span className="sr">Pod: </span><b>{pod.name}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></summary>
      <div className="menu">
        <form action={switchPod}>
          {pods.map((p) => (
            <button key={p.id} name="pod" value={p.id} aria-current={p.id === pod.id || undefined}><span>{p.name}</span><small>{p.people === 1 ? "Just you" : `${p.people} people`}</small></button>
          ))}
        </form>
        <Link href="/pod">People and invites</Link>
        <Link href="/pod/new">Start a pod</Link>
      </div>
    </details>
  );
}

export function NoPod() {
  return (
    <Screen grid>
      <Intro title="You’re not in a pod">A pod is a group of family or friends with its own leaderboard. Start one, or open an invite link to join someone else’s.</Intro>
      <div className="foot">
        <Link className="primary button" href="/pod/new">Start a pod</Link>
        <form action={logOut}><button className="link">Log out</button></form>
      </div>
    </Screen>
  );
}
