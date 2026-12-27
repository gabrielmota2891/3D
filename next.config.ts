import type { NextConfig } from "next";
import { uploadLimit } from "./lib/upload.ts";

const config: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_UPLOAD_LIMIT: String(uploadLimit(process.env)) },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;
