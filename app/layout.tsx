import "@fontsource-variable/red-hat-display";
import "./globals.css";
import { APP_NAME, TAGLINE } from "@/lib/messages.ts";
import type { Metadata, Viewport } from "next";
/** Chrome on Android offers its install prompt once, often before the card that uses it is on the page, so keep it. */
const KEEP_PROMPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.installPrompt=e;dispatchEvent(new Event("installready"))})`;
export const metadata: Metadata = { title: APP_NAME, description: TAGLINE, appleWebApp: { title: APP_NAME }, robots: { index: false } };
export const viewport: Viewport = { themeColor: "#1b1917", colorScheme: "dark" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><script dangerouslySetInnerHTML={{ __html: KEEP_PROMPT }} /><main>{children}</main></body></html>;
}
