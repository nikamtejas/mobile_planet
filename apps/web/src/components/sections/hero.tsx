import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Hero3DLayer } from '@/components/sections/hero-3d-layer';

/**
 * Home hero. The heading/CTA/backdrop are server-rendered (this is the LCP element
 * and what crawlers index). The 3D parallax is an optional, capability-gated layer
 * mounted client-side behind the content — see <Hero3DLayer/>.
 */
export async function Hero() {
  const t = await getTranslations('home');
  const tNav = await getTranslations('nav');

  // Served from our own CDN. Leave unset to ship the static hero only.
  const textureUrl = process.env.NEXT_PUBLIC_HERO_TEXTURE_URL;
  const depthUrl = process.env.NEXT_PUBLIC_HERO_DEPTH_URL;

  return (
    <section className="relative isolate overflow-hidden">
      {/* LCP-safe static backdrop — always rendered, no external asset to download. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/15 via-background to-accent/15"
      />
      <Hero3DLayer textureUrl={textureUrl} depthUrl={depthUrl} />

      <div className="container relative z-10 mx-auto flex min-h-svh flex-col items-center justify-center gap-6 py-16 text-center">
        <span className="inline-flex items-center rounded-full border border-border bg-background/70 px-3 py-1 text-sm font-medium text-muted-foreground backdrop-blur">
          {t('badge')}
        </span>

        <h1 className="max-w-3xl text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">
          {t('title')}
        </h1>

        <p className="max-w-prose text-pretty text-base text-muted-foreground sm:text-lg">
          {t('subtitle')}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {t('ctaPrimary')}
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-md border border-input bg-background/80 px-6 font-semibold backdrop-blur transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {t('ctaSecondary')}
          </Link>
        </div>

        {/* Minimal locale switcher to prove i18n routing works. */}
        <nav aria-label={tNav('language')} className="mt-6 flex items-center gap-4 text-sm">
          <Link href="/" locale="en" className="text-muted-foreground hover:text-foreground">
            {tNav('english')}
          </Link>
          <span aria-hidden className="text-border">
            |
          </span>
          <Link href="/" locale="mr" className="text-muted-foreground hover:text-foreground">
            {tNav('marathi')}
          </Link>
        </nav>
      </div>
    </section>
  );
}
