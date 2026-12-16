import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // standalone-сборка нужна только песочнице предпросмотра (bun start);
  // на Vercel — обычный билд платформы
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
