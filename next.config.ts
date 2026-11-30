import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/api/conventions/**": [
      "./src/lib/conventions/fonts/**/*",
      "./src/lib/conventions/assets/**/*",
    ],
  },
};

export default nextConfig;
