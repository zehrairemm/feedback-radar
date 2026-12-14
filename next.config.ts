import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // 8 görsel × 4 MB + multipart ek yükü (bkz. src/lib/screenshot-limits.ts)
    serverActions: { bodySizeLimit: "33mb" },
  },
  images: {
    // next/image yalnızca kendi ekran görüntüsü ucumuzu küçültüp yeniden boyutlandırsın
    localPatterns: [{ pathname: "/api/screenshots/**", search: "" }],
  },
  partialPrefetching: true,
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
