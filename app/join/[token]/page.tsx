import { Submit } from "@/components/submit.tsx";
import { Timezone } from "@/components/timezone.tsx";
import { join } from "@/lib/actions.ts";
import { hash } from "@/lib/crypto.ts";
import { db } from "@/lib/db.ts";
import { isDemo } from "@/lib/env.ts";

export const dynamic = "force-dynamic";

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [m] = isDemo() ? [] : await db()`select name from members where invite_hash = ${hash(token)}`;
  if (!m) return <><h1>This link doesn’t work</h1><p>It may have been replaced. Ask for a new one.</p></>;
  return (
    <>
      <h1>Hi {m.name}</h1>
      <p>Next you’ll connect your device and choose what the family can see.</p>
      <form action={join}><input type="hidden" name="token" value={token} /><Timezone /><Submit busy="Opening…">Continue as {m.name}</Submit></form>
    </>
  );
}
