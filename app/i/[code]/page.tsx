import Link from "next/link";
import { Intro } from "@/components/intro.tsx";
import { CheckEmail, MESSAGE as LOGIN } from "@/components/login.tsx";
import { Screen } from "@/components/screen.tsx";
import { Submit } from "@/components/submit.tsx";
import { Timezone } from "@/components/timezone.tsx";
import { acceptInvite, requestCode, switchPod } from "@/lib/actions.ts";
import { isDemo } from "@/lib/env.ts";
import { names } from "@/lib/format.ts";
import { emailLoginReady } from "@/lib/login.ts";
import { APP_NAME, MESSAGE } from "@/lib/messages.ts";
import { MAX_PEOPLE, podByCode, podOf } from "@/lib/pods.ts";
import { currentMember, loginEmail } from "@/lib/session.ts";

export const dynamic = "force-dynamic";

/** A pod's invite link. Anyone holding it can join, with an account or without. */
export default async function Invited({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ m?: string }> }) {
  const { code } = await params, { m } = await searchParams, said = LOGIN[m ?? ""] ?? MESSAGE[m ?? ""];
  const pod = isDemo() ? null : await podByCode(code), me = isDemo() ? null : await currentMember();
  if (!pod) {
    return (
      <Screen grid>
        <Intro title="This link doesn’t work">It may have been replaced. Ask whoever sent it for a new one.</Intro>
        <div className="foot"><Link className="primary button" href="/">{me ? "Go to the leaderboard" : "Go to login"}</Link></div>
      </Screen>
    );
  }
  const banner = said && <p className="banner" role="status">{said}</p>;
  if (me && (await podOf(me.id, pod.id))) {
    return (
      <Screen grid>
        <Intro title={pod.name}>You’re already in this pod.</Intro>
        <div className="foot"><form action={switchPod}><input type="hidden" name="pod" value={pod.id} /><Submit>See the leaderboard</Submit></form></div>
      </Screen>
    );
  }
  if (pod.people >= MAX_PEOPLE) {
    return (
      <Screen grid>
        <Intro title={`${pod.name} is full`}>{MAX_PEOPLE} people is the most a pod can hold.</Intro>
        <div className="foot"><Link className="primary button" href="/">{me ? "Go to the leaderboard" : "Go to login"}</Link></div>
      </Screen>
    );
  }
  if (me) {
    const shared = [me.share_steps && "steps and workouts", me.share_sleep && "sleep", me.share_hrv && "HRV", me.share_rhr && "resting heart rate"].filter((s) => s !== false);
    return (
      <Screen grid>
        <Intro title={`Join ${pod.name}?`}>{shared.length ? `This pod will see your ${names(shared)}, the same as your other pods.` : "This pod won’t see any of your numbers, because you’ve turned off sharing."}</Intro>
        <div className="foot">
          {banner}
          <form action={acceptInvite}><input type="hidden" name="invite" value={pod.code} /><Submit busy="Joining…">Join as {me.name}</Submit></form>
          <p className="note"><Link href="/settings">Change what you share</Link></p>
        </div>
      </Screen>
    );
  }
  if (!emailLoginReady()) {
    return (
      <Screen grid>
        <Intro title={`Join ${pod.name}`}>Email isn’t set up here yet, so new people need a personal link. Ask whoever set this up.</Intro>
        <div className="foot"><Link className="primary button" href="/">Go to login</Link></div>
      </Screen>
    );
  }
  const to = await loginEmail();
  if (to?.invite === pod.code) return <CheckEmail email={to.email} invite={pod.code} said={said}>A 6-digit code is on its way to <b>{to.email}</b>.</CheckEmail>;
  return (
    <Screen grid>
      <Intro title={`Join ${pod.name}`}>You’re invited to a pod on {APP_NAME}, the health and fitness leaderboard for family and friends.</Intro>
      <div className="foot">
        {banner}
        <form action={requestCode} className="stack">
          <input type="hidden" name="invite" value={pod.code} /><Timezone />
          <label className="line">Your name<input name="name" required maxLength={40} autoComplete="given-name" /></label>
          <label className="line">Email<input name="email" type="email" required autoComplete="email" autoCapitalize="none" placeholder="you@example.com" /></label>
          <Submit busy="Sending…">Send me a code</Submit>
        </form>
        <p className="note">You’ll choose what the pod can see next.</p>
      </div>
    </Screen>
  );
}
