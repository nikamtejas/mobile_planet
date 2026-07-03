import { RequireCap } from '@/components/admin/require-cap';
import { RefundsAdminView } from '@/components/admin/refunds-admin-view';

export default function AdminRefundsPage() {
  return (
    <RequireCap cap="ops">
      <RefundsAdminView />
    </RequireCap>
  );
}
