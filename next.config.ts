import type { NextConfig } from "next";

const isTauri = process.env.TAURI_BUILD === "true";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },

  cacheComponents: !isTauri,
  partialPrefetching: !isTauri,

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  ...(isTauri && {
    output: "export",
    images: {
      unoptimized: true,
    },
  }),
};

export default nextConfig;
