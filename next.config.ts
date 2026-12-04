import type { NextConfig } from "next";

const apiOrigin = (process.env.RESTAURANT_API_ORIGIN || "https://restaurant-order-analysis-api.vercel.app").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        {
          source: "/api/v1/:path*",
          destination: `${apiOrigin}/api/v1/:path*`,
        },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;
