import Link from "next/link";
import { redirect } from "next/navigation";
import { Back, Screen } from "@/components/screen.tsx";
import { Submit } from "@/components/submit.tsx";
import { startPod } from "@/lib/actions.ts";
import { here } from "@/lib/here.ts";
import { MESSAGE } from "@/lib/messages.ts";

export const dynamic = "force-dynamic";

export default async function NewPod({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  if (!(await here())) redirect("/");
  const message = MESSAGE[(await searchParams).m ?? ""];
  return (
    <Screen back={<Link className="round" href="/" aria-label="Back"><Back /></Link>}>
      <div className="ask"><h1>Name your pod</h1><p>It gets its own leaderboard. Your device counts here too, starting today, and the pod sees the same things as your others.</p></div>
      {message && <p className="banner" role="status">{message}</p>}
      <form action={startPod} className="fill">
        <label className="line">Name<input name="name" required maxLength={30} autoComplete="off" autoFocus placeholder="Sunday runners" /></label>
        <div className="foot"><Submit busy="Starting…">Start pod</Submit></div>
      </form>
    </Screen>
  );
}
