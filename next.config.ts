import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'export', // Enables static export
  basePath: '/sketches', // Replace with your repo name
  images: {
    unoptimized: true, // Necessary because GitHub Pages doesn't support Next.js Image Optimization
  },
};

export default nextConfig;
