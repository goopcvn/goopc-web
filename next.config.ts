import type { NextConfig } from "next";

// Static files only: a page view runs no code.
const nextConfig: NextConfig = { output: "export", images: { unoptimized: true } };
export default nextConfig;
