import Link from 'next/link';
import { NewsletterSignup } from '@/components/marketing/newsletter-signup';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-muted/30">
      <div className="container mx-auto grid gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-lg font-extrabold">Mobile Planet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            New, refurbished &amp; buyback smartphones at honest prices — across India.
          </p>
        </div>
        <nav aria-label="Shop" className="text-sm">
          <p className="mb-2 font-semibold">Shop</p>
          <ul className="space-y-1 text-muted-foreground">
            <li><Link href="/search" className="hover:text-foreground">All phones</Link></li>
            <li><Link href="/category/flagship" className="hover:text-foreground">Flagships</Link></li>
            <li><Link href="/category/budget" className="hover:text-foreground">Budget phones</Link></li>
            <li><Link href="/search?condition=refurbished" className="hover:text-foreground">Refurbished</Link></li>
          </ul>
        </nav>
        <nav aria-label="Account" className="text-sm">
          <p className="mb-2 font-semibold">You</p>
          <ul className="space-y-1 text-muted-foreground">
            <li><Link href="/wishlist" className="hover:text-foreground">Wishlist</Link></li>
            <li><Link href="/compare" className="hover:text-foreground">Compare</Link></li>
          </ul>
        </nav>
        <nav aria-label="Help" className="text-sm">
          <p className="mb-2 font-semibold">Help &amp; trust</p>
          <ul className="space-y-1 text-muted-foreground">
            <li><Link href="/warranty" className="hover:text-foreground">Warranty</Link></li>
            <li><Link href="/returns" className="hover:text-foreground">Returns &amp; RMA</Link></li>
            <li><Link href="/stores" className="hover:text-foreground">Store locator</Link></li>
            <li><Link href="/buyback" className="hover:text-foreground">Sell your phone</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="container mx-auto flex flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Get deals &amp; drops</p>
            <p className="text-sm text-muted-foreground">GST-inclusive ₹ pricing · EMI at checkout.</p>
          </div>
          <NewsletterSignup />
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Mobile Planet. All rights reserved.
      </div>
    </footer>
  );
}
