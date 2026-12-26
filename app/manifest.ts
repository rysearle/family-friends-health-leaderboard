import { APP_NAME, TAGLINE } from "@/lib/messages.ts";
import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: APP_NAME, short_name: APP_NAME, description: TAGLINE, start_url: "/", display: "standalone", background_color: "#1b1917", theme_color: "#1b1917",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
