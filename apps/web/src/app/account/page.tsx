import type { Metadata } from 'next';
import { AccountView } from '@/components/account/account-view';

export const metadata: Metadata = {
  title: 'Your account · Mobile Planet',
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountView />;
}
