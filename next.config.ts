import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

const privateRoutes = ["api", "admin", "account", "prayer", "calendar", "resources"];

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  turbopack: {
    root: dirname,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      ...privateRoutes.map((route) => ({
        source: `/${route}/:path*`,
        headers: [{ key: "Cache-Control", value: "no-store" }],
      })),
      {
        source: "/account/invitation",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/prayer/:date/pdf",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
