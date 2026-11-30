import { imageRemotePatterns } from "./src/lib/imageHosts.mjs";

/** @type {import('next').NextConfig} */

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
];

const nextConfig = {
  poweredByHeader: false,
  images: {
    // Only these hosts go through the image optimizer. Admin-entered URLs on
    // other hosts are rendered with `unoptimized` (see src/lib/imageHosts.mjs),
    // so /_next/image cannot be used as an open proxy.
    remotePatterns: imageRemotePatterns
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  }
};

export default nextConfig;
