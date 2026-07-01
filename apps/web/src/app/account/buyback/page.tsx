import type { Metadata } from 'next';
import { BuybackView } from '@/components/account/buyback-view';

export const metadata: Metadata = { title: 'Your trade-ins', robots: { index: false, follow: false } };

export default function AccountBuybackPage() {
  return <BuybackView />;
}
