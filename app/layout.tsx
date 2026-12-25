import "@fontsource-variable/red-hat-display";
import "./globals.css";
import type { Metadata, Viewport } from "next";
export const metadata: Metadata = { title: "Family leaderboard", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#1b1917", colorScheme: "dark" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><main>{children}</main></body></html>;
}
