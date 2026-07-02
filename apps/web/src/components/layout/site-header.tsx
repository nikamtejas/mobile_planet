import Link from 'next/link';
import { Smartphone } from 'lucide-react';
import { fetchCategories } from '@/lib/api';
import { SearchBox } from '@/components/search/search-box';
import { HeaderActions } from './header-actions';

export async function SiteHeader() {
  const categories = await fetchCategories();
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      {/* Keyboard users can jump straight past the navigation. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="container mx-auto flex flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-extrabold">
            <Smartphone className="h-6 w-6 text-primary" aria-hidden />
            Mobile Planet
          </Link>
          <div className="hidden flex-1 md:block">
            <SearchBox />
          </div>
          <div className="ml-auto">
            <HeaderActions />
          </div>
        </div>
        <div className="md:hidden">
          <SearchBox />
        </div>
        <nav className="flex gap-4 overflow-x-auto text-sm text-muted-foreground">
          <Link href="/search" className="whitespace-nowrap hover:text-foreground">
            All phones
          </Link>
          <Link href="/buyback" className="whitespace-nowrap font-medium text-primary hover:text-primary/80">
            Sell your phone
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/category/${c.slug}`}
              className="whitespace-nowrap capitalize hover:text-foreground"
            >
              {c.name}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
