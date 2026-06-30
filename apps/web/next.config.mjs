import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Consume the shared workspace package as source-or-dist transparently.
  transpilePackages: ['@mobile-planet/types'],
  images: {
    formats: ['image/avif', 'image/webp'],
    // Media is served from our own CDN (Cloudinary/S3) — never hotlinked.
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
  },
};

export default withNextIntl(nextConfig);
