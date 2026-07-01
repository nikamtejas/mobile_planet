export const SITE = {
  name: 'Mobile Planet',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  description:
    'New, certified refurbished, and buyback smartphones at honest prices. Fast delivery across India.',
} as const;
