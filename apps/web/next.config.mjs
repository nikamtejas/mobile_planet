/** Security headers applied to every route (API-side headers come from helmet). */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Consume the shared workspace package as source-or-dist transparently.
  transpilePackages: ['@mobile-planet/types'],
  // Serve fully-blocking <head> metadata (no streaming) to crawlers that don't
  // execute JS — otherwise async generateMetadata output lands in the <body>.
  htmlLimitedBots:
    /Chrome-Lighthouse|Mediapartners-Google|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|facebookexternalhit|WhatsApp|Twitterbot|LinkedInBot/i,
  images: {
    formats: ['image/avif', 'image/webp'],
    // Media is served from our own CDN (Cloudinary/S3) — never hotlinked.
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
    // Cache optimized images at the edge/CDN for a week.
    minimumCacheTTL: 604800,
  },
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};

export default nextConfig;
