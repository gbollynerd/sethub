import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "SetHub — Your set, all in one place",
    short_name: "SetHub",
    description: "Your class community: chat, dues, events, elections, birthdays and projects.",
    start_url: "/app?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F6F4EC",
    theme_color: "#0898A0",
    categories: ["social", "education", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Chat", url: "/app?source=pwa&go=chat", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Dues & payments", url: "/app?source=pwa&go=finances/my-dues", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Notifications", url: "/app?source=pwa&go=notifications", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
