import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    // Tab and invite links carry a secret in the query: never leak them through Referer.
    return [{ source: "/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
  },
  async rewrites() {
    // The Untangler is a static single-page build in public/untangler (source: untangler/).
    return [{ source: "/untangler", destination: "/untangler/index.html" }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
