import { RequireCap } from '@/components/admin/require-cap';
import { BuybackAdminView } from '@/components/admin/buyback-admin-view';

export default function AdminBuybackPage() {
  return (
    <RequireCap cap="ops">
      <BuybackAdminView />
    </RequireCap>
  );
}
