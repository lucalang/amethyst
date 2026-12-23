import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Legacy note images load from signed Supabase Storage URLs; R2 images from presigned R2 URLs.
const originOf = (value: string | undefined) => {
  try {
    return new URL(value ?? "").origin;
  } catch {
    return "";
  }
};
const supabaseOrigin = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseRealtimeOrigin = /^https?:\/\//.test(supabaseOrigin) ? supabaseOrigin.replace(/^http/, "ws") : "";
const r2Origin = originOf(process.env.R2_ENDPOINT || (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : ""));
const storageOrigins = [supabaseOrigin, r2Origin].filter(Boolean).join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Remote artwork is served same-origin by the authenticated /api/image proxy.
  `img-src 'self' data: blob: ${storageOrigins}`.trim(),
  "font-src 'self'",
  `connect-src 'self' ${storageOrigins} ${supabaseRealtimeOrigin}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Lets the Playwright dev server run next to `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  typescript: {
    tsconfigPath: isDev ? "tsconfig.json" : "tsconfig.build.json",
  },
  poweredByHeader: false,
  experimental: {
    // Build workers default to the host's core count, not the container's: on large build hosts that runs dozens
    // of workers in an 8 GB machine and the build stalls. Matches Vercel's 2-core build machines.
    cpus: 2,
    // Vercel restores the Turbopack cache from the previous deployment. Building on a stale cache peaks at ~11 GB
    // (vs ~4.5 GB cold), which swaps the 8 GB build machine until the 45-minute timeout. Always build cold.
    turbopackFileSystemCacheForBuild: false,
  },
  async redirects() {
    return [
      ...["profile", "themes", "frames", "appearance"].map((section) => ({
        source: `/settings/${section}`,
        destination: `/customization/${section}`,
        permanent: true,
      })),
      { source: "/settings/stats", destination: "/stats/user", permanent: true },
      { source: "/settings/amethyst-stats", destination: "/stats/other", permanent: true },
      { source: "/arcade/shop", destination: "/shop/cosmetics", permanent: true },
      { source: "/arcade/lootboxes", destination: "/shop/cases", permanent: true },
    ];
  },
  async headers() {
    const shared = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    ];
    return [
      // The Throne Room's model, textures and baked light: the folder is versioned, so its files never change.
      { source: "/throne-room/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The rendered lootbox cases, versioned the same way.
      { source: "/cases/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The rendered artwork frames, versioned the same way.
      { source: "/frames/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Pictures of the game cosmetics, versioned the same way.
      { source: "/cosmetics/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: "/:path((?!api/image$).*)",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }, ...shared],
      },
      {
        // Any short SHA, so newly built demos work without restarting the server; only registered demos have files.
        // 'wasm-unsafe-eval' lets whole-app demos compile their in-browser database; connect-src stays 'none'.
        source: "/demos/:sha([0-9a-f]{7})/:path+",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; object-src 'none'" },
          ...shared.filter((header) => header.key !== "X-Frame-Options"),
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // Proxied artwork (possibly SVG) opened directly must never run script on this origin.
        source: "/api/image",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" }, ...shared],
      },
      {
        // Game sound effects: static and reused in every game.
        source: "/sfx/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
      {
        // The image proxy and note-image redirects set their own private caching headers.
        source: "/api/:path((?!image$|artwork$|attachments/).*)",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
