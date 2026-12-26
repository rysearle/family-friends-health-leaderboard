import "@fontsource-variable/red-hat-display";
import "./globals.css";
import { APP_NAME, TAGLINE } from "@/lib/messages.ts";
import type { Metadata, Viewport } from "next";
export const metadata: Metadata = { title: APP_NAME, description: TAGLINE, appleWebApp: { title: APP_NAME }, robots: { index: false } };
export const viewport: Viewport = { themeColor: "#1b1917", colorScheme: "dark" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><main>{children}</main></body></html>;
}
