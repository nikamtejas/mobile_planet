import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Warranty policy',
  description: 'Warranty coverage for new and certified refurbished phones at Mobile Planet.',
  alternates: { canonical: '/warranty' },
};

export default function WarrantyPage() {
  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-10 [&_p]:mt-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold">
      <h1 className="text-3xl font-extrabold">Warranty policy</h1>

      <h2>New devices</h2>
      <p className="text-muted-foreground">
        New phones carry the full manufacturer warranty (typically 12 months) from the date of
        invoice. Claims are serviced through the brand&apos;s authorised service centres; keep your
        Mobile Planet tax invoice as proof of purchase.
      </p>

      <h2>Certified refurbished devices</h2>
      <p className="text-muted-foreground">
        Every refurbished device passes our 40-point inspection and is graded A, B or C. Refurbished
        phones include a Mobile Planet warranty (shown on each product page — commonly 6–12 months)
        covering functional defects. Cosmetic wear consistent with the stated grade is not a defect.
      </p>

      <h2>What&apos;s not covered</h2>
      <p className="text-muted-foreground">
        Physical/liquid damage after delivery, unauthorised repairs, tampered IMEI, and normal
        battery wear are not covered. Accessories carry a 3-month warranty.
      </p>

      <h2>How to claim</h2>
      <p className="text-muted-foreground">
        Raise a request from your orders page or visit any Mobile Planet store with your invoice.
        See our <a className="text-accent hover:underline" href="/returns">returns &amp; RMA policy</a>{' '}
        for replacements and refunds.
      </p>
    </main>
  );
}
