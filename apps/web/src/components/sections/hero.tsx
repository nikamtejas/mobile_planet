import Link from 'next/link';
import { RefreshCw, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import { Hero3DLayer } from '@/components/sections/hero-3d-layer';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Home hero. Heading/CTAs and the static phone poster are server-rendered (LCP +
 * indexable). The 3D phone is an optional, capability-gated layer over the poster.
 */
export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-primary/10 via-background to-accent/10">
      <div className="container mx-auto grid items-center gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
        <div className="space-y-6">
          <span className="inline-flex items-center rounded-full border border-border bg-background/70 px-3 py-1 text-sm font-medium text-muted-foreground backdrop-blur">
            New · Refurbished · Buyback
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            Phones you can trust, prices you&apos;ll love
          </h1>
          <p className="max-w-prose text-base text-muted-foreground sm:text-lg">
            Shop new and certified refurbished smartphones, or exchange your old device — with EMI
            and fast delivery across India.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/search" className={cn(buttonVariants({ variant: 'primary' }))}>
              Shop phones
            </Link>
            <Link
              href="/search?condition=refurbished"
              className={cn(buttonVariants({ variant: 'secondary' }))}
            >
              Refurbished deals
            </Link>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
              Warranty assured
            </li>
            <li className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary" aria-hidden />
              7-day returns
            </li>
            <li className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-primary" aria-hidden />
              Fast delivery
            </li>
          </ul>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-sm">
          {/* Static poster = LCP element + non-3D fallback */}
          <div className="absolute inset-0 flex items-center justify-center">
            <Smartphone className="h-40 w-40 text-primary/30" strokeWidth={1} aria-hidden />
          </div>
          <Hero3DLayer />
        </div>
      </div>
    </section>
  );
}
