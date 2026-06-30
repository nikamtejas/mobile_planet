import { setRequestLocale } from 'next-intl/server';
import { Hero } from '@/components/sections/hero';

export default async function HomePage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  return (
    <main id="main">
      <Hero />
    </main>
  );
}
