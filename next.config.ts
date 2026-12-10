import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // ali-oss lazily requires optional proxy helpers; keep it as an external
  // Node dependency so Turbopack does not try to bundle them.
  serverExternalPackages: ["ali-oss"],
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
