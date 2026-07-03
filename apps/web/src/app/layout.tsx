import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Noto_Sans } from 'next/font/google';
import { SITE } from '@/lib/site';
import { StoreProvider } from '@/providers/store';
import { AuthProvider } from '@/providers/auth';
import { CartProvider } from '@/providers/cart';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { CompareBar } from '@/components/compare/compare-bar';
import { WhatsAppButton } from '@/components/marketing/whatsapp-button';
import { AnalyticsScripts } from '@/components/analytics-scripts';
import { ErrorReporter } from '@/components/error-reporter';
import './globals.css';

const notoSans = Noto_Sans({
  subsets: ['latin'],
  variable: '--font-latin',
  // 'optional': first visit paints immediately with the metric-matched fallback
  // (no font-swap repaint → LCP = first paint); repeat visits get Noto from cache.
  display: 'optional',
});

// Set the theme class before first paint to avoid a flash of the wrong theme.
const noFlashThemeScript = `(function(){try{var e=localStorage.getItem('theme');var d=e?e==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Buy, Sell & Exchange Phones`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    title: `${SITE.name} — Buy, Sell & Exchange Phones`,
    description: SITE.description,
    url: SITE.url,
  },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={notoSans.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashThemeScript }} />
      </head>
      <body className="min-h-svh bg-background font-sans text-foreground antialiased">
        <AuthProvider>
          <CartProvider>
            <StoreProvider>
              <SiteHeader />
              {children}
              <SiteFooter />
              <CompareBar />
              <WhatsAppButton />
            </StoreProvider>
          </CartProvider>
        </AuthProvider>
        <AnalyticsScripts />
        <ErrorReporter />
      </body>
    </html>
  );
}
