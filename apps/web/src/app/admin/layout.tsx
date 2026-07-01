import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/admin-shell';

// The admin console must never be indexed.
export const metadata: Metadata = {
  title: 'Admin · Mobile Planet',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main">
      <AdminShell>{children}</AdminShell>
    </main>
  );
}
