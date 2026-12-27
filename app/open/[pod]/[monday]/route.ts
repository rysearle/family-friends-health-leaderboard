import { redirect } from "next/navigation";
import { isDemo } from "@/lib/env.ts";
import { podOf } from "@/lib/pods.ts";
import { currentMember, setPod } from "@/lib/session.ts";

/** Links in the Monday email land here, so the week opens in the right pod. */
export async function GET(_: Request, { params }: { params: Promise<{ pod: string; monday: string }> }) {
  const { pod, monday } = await params, me = isDemo() ? null : await currentMember();
  if (!me || !(await podOf(me.id, pod)) || !/^\d{4}-\d{2}-\d{2}$/.test(monday)) redirect("/");
  await setPod(pod);
  redirect(`/week/${monday}`);
}
