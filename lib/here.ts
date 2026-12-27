import { isDemo } from "./env.ts";
import { loadPeople } from "./data.ts";
import { podsOf, type Pod } from "./pods.ts";
import { samplePeople, SAMPLE_PODS } from "./sample.ts";
import type { Person, SavedWeek } from "./score.ts";
import { chosenPod, currentMember } from "./session.ts";
import type { Member } from "./types.ts";
import { savedWeeks } from "./weeks.ts";

export type Here = { demo: boolean; me: Member | null; pods: Pod[]; pod: Pod | null };
/** Who is looking, and which of their pods is on screen. Null if they aren't logged in. */
export async function here(): Promise<Here | null> {
  const demo = isDemo(), me = demo ? null : await currentMember();
  if (!demo && !me) return null;
  const pods = demo ? SAMPLE_PODS : await podsOf(me!.id), chosen = await chosenPod();
  return { demo, me, pods, pod: pods.find((p) => p.id === chosen) ?? pods[0] ?? null };
}
/** Everyone in the pod on screen, with its settled weeks. */
export async function boardOf({ demo }: Here, pod: Pod, back?: number): Promise<{ people: Person[]; oldestSync: Date | null; saved: SavedWeek[] }> {
  if (demo) return { people: samplePeople(pod.id), oldestSync: null, saved: [] };
  return { ...(await loadPeople(pod.id, back)), saved: await savedWeeks(pod.id) };
}
