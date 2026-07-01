import type { Metadata } from 'next';
import { BuybackAdminView } from '@/components/admin/buyback-admin-view';

export const metadata: Metadata = { title: 'Buyback admin', robots: { index: false, follow: false } };

export default function AdminBuybackPage() {
  return <BuybackAdminView />;
}
