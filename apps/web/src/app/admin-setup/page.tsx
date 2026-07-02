import type { Metadata } from 'next';
import { AdminSetupView } from '@/components/admin/admin-setup-view';

// Bootstrap page for creating staff accounts with the setup secret key.
// Never indexed; the real gate is the server-side ADMIN_SETUP_KEY check.
export const metadata: Metadata = {
  title: 'Staff setup · Mobile Planet',
  robots: { index: false, follow: false },
};

export default function AdminSetupPage() {
  return <AdminSetupView />;
}
