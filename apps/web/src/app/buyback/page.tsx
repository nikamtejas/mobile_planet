import type { Metadata } from 'next';
import { BuybackWizard } from '@/components/buyback/buyback-wizard';

export const metadata: Metadata = {
  title: 'Sell your phone — instant quote',
  description:
    'Get an instant buyback quote for your old phone. Adjust it against a new phone or take cash. Free pickup or store drop-off across India.',
  alternates: { canonical: '/buyback' },
};

export default function BuybackPage() {
  return (
    <main id="main" className="container mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-extrabold">Sell or exchange your phone</h1>
      <p className="mt-1 text-muted-foreground">
        Answer a few questions and get an instant, transparent quote.
      </p>
      <div className="mt-8">
        <BuybackWizard />
      </div>
    </main>
  );
}
