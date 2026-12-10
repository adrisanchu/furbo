import type { MetadataRoute } from "next";

/**
 * Web app manifest (PRD §10 fase 4): makes Futgrup installable on the home
 * screen. Icons come from `scripts/generate-icons.tsx`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Futgrup",
    short_name: "Futgrup",
    description: "El partido con tus amigos, organizado en un minuto.",
    lang: "es",
    dir: "ltr",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0d10",
    theme_color: "#0b0d10",
    categories: ["sports", "social", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Mis partidos", url: "/partidos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Grupos", url: "/grupos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
