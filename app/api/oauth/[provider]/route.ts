import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/crypto.ts";
import { appUrl, isDemo } from "@/lib/env.ts";
import { exchangeCode } from "@/lib/providers/oauth.ts";
import { ouraOAuth } from "@/lib/providers/oura.ts";
import { whoopOAuth } from "@/lib/providers/whoop.ts";
import { currentMember, takeOAuthState } from "@/lib/session.ts";
import { saveConnection, syncMember } from "@/lib/sync.ts";

export const maxDuration = 60;

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  if (isDemo()) return new NextResponse("Not available with sample data", { status: 404 });
  const { provider } = await params;
  const q = req.nextUrl.searchParams;
  const [saved, member] = [await takeOAuthState(), await currentMember()];
  const back = (m: string) => NextResponse.redirect(`${appUrl()}/${saved?.joining ? "welcome?step=device&" : "settings?"}m=${m}`);
  const code = q.get("code");
  if (!saved || !member || saved.memberId !== member.id || saved.provider !== provider || !safeEqual(saved.state, q.get("state") ?? "")) return back("expired");
  if (!code) return back("declined");
  const config = provider === "whoop" ? whoopOAuth : ouraOAuth;
  try {
    await saveConnection(member.id, config.name, await exchangeCode(config, code));
  } catch (e) {
    console.error(`connect failed: ${provider}: ${e instanceof Error ? e.message : "unknown"}`);
    return back("failed");
  }
  return back((await syncMember(member.id)) === "ok" ? "connected" : "nosync");
}
