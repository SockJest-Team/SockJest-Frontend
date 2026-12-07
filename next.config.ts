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
    // geolocation=(self): permite al LocationPicker pedir la ubicación
    // actual del usuario (funciona en local http://localhost y en
    // producción HTTPS; los navegadores exigen HTTPS fuera de localhost).
    value: "camera=(), microphone=(), geolocation=(self)",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // js.stripe.com: SDK de Stripe (Payment Element en el checkout).
      "script-src 'self' 'unsafe-inline' https://js.stripe.com",
      "style-src 'self' 'unsafe-inline'",
      // https: cubre los tiles del mapa (OpenStreetMap y Esri).
      "img-src 'self' data: https:",
      "connect-src 'self'" +
        // API de producción (Azure) y su WebSocket.
        " https://livebidapi-cwebcvfvh3d9f2hj.brazilsouth-01.azurewebsites.net" +
        " wss://livebidapi-cwebcvfvh3d9f2hj.brazilsouth-01.azurewebsites.net" +
        // Backend alterno (Render) y su WebSocket.
        " https://sockjest-backend.onrender.com" +
        " wss://sockjest-backend.onrender.com" +
        // Base de datos (Supabase).
        " https://kshrbobyozqyydzzlfps.supabase.co" +
        // Geocodificación inversa del LocationPicker (OpenStreetMap).
        " https://nominatim.openstreetmap.org" +
        // Pasarela de pagos Stripe (API + telemetría del Payment Element).
        " https://*.stripe.com" +
        // Desarrollo local: HTTP **y** WebSocket (socket.io usa ws://).
        " http://localhost:3000 http://localhost:4000" +
        " ws://localhost:3000 ws://localhost:4000" +
        // Desarrollo por LAN: HTTP **y** WebSocket.
        " http://192.168.0.120:3000 http://192.168.0.120:4000" +
        " ws://192.168.0.120:3000 ws://192.168.0.120:4000",
      "font-src 'self' data:",
      // El Payment Element de Stripe vive en un iframe de hooks.stripe.com.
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
