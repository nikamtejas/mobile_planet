import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Returns & RMA policy',
  description: 'Easy 7-day returns and RMA process for phones bought at Mobile Planet.',
  alternates: { canonical: '/returns' },
};

export default function ReturnsPage() {
  return (
    <main id="main" className="container mx-auto max-w-3xl px-4 py-10 [&_p]:mt-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold">
      <h1 className="text-3xl font-extrabold">Returns &amp; RMA</h1>

      <h2>7-day returns</h2>
      <p className="text-muted-foreground">
        Not happy? Return most phones within 7 days of delivery for a full refund, provided the
        device is in original condition with all accessories, box and bill. Activation-locked
        devices cannot be accepted.
      </p>

      <h2>How to raise an RMA</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-6 text-muted-foreground">
        <li>Open the order from your account and choose &ldquo;Return / replace&rdquo;.</li>
        <li>Pick a reason and a pickup slot (or drop the device at any store).</li>
        <li>We inspect on receipt and initiate the refund/replacement.</li>
      </ol>

      <h2>Refund timelines</h2>
      <p className="text-muted-foreground">
        Prepaid orders are refunded to the original payment method within 5–7 business days of
        inspection. COD orders are refunded to your bank/UPI. Trade-in credits are reversed to your
        Mobile Planet account.
      </p>

      <h2>Replacements &amp; defects</h2>
      <p className="text-muted-foreground">
        Dead-on-arrival or defective units are replaced free within the warranty window. See the{' '}
        <a className="text-accent hover:underline" href="/warranty">warranty policy</a> for coverage.
      </p>
    </main>
  );
}
