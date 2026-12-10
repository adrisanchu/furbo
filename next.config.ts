import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standard output so the app can also run on a VPS (PRD §8, option 2).
  output: "standalone",
  async headers() {
    return [
      {
        // The service worker must never be served stale, or fixes to it would
        // take a day to reach installed apps; it only loads scripts from us.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
