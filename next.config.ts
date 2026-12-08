import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",



    value: "camera=(), microphone=(), geolocation=(self)",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",

      "script-src 'self' 'unsafe-inline' https://js.stripe.com",
      "style-src 'self' 'unsafe-inline'",

      "img-src 'self' data: https:",
      "connect-src 'self'" +

        " https://livebidapi-cwebcvfvh3d9f2hj.brazilsouth-01.azurewebsites.net" +
        " wss://livebidapi-cwebcvfvh3d9f2hj.brazilsouth-01.azurewebsites.net" +

        " https://sockjest-backend.onrender.com" +
        " wss://sockjest-backend.onrender.com" +

        " https://kshrbobyozqyydzzlfps.supabase.co" +

        " https://nominatim.openstreetmap.org" +

        " https://*.stripe.com" +

        " http://localhost:3000 http://localhost:4000" +
        " ws://localhost:3000 ws://localhost:4000" +

        " http://192.168.0.120:3000 http://192.168.0.120:4000" +
        " ws://192.168.0.120:3000 ws://192.168.0.120:4000",
      "font-src 'self' data:",

      "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
