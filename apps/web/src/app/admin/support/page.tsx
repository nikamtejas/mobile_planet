import { RequireCap } from '@/components/admin/require-cap';
import { SupportAdminView } from '@/components/admin/support-admin-view';

export default function AdminSupportPage() {
  return (
    <RequireCap cap="ops">
      <SupportAdminView />
    </RequireCap>
  );
}
