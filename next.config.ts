import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'export', // Enables static export
  basePath: '/sketches', // Replace with your repo name
  images: {
    unoptimized: true, // Necessary because GitHub Pages doesn't support Next.js Image Optimization
  },
  turbopack: {
    // Pin the workspace root to this project so Next doesn't get confused by the
    // stray package-lock.json in the home directory ("multiple lockfiles" warning).
    root: __dirname,
  },
};

export default nextConfig;
