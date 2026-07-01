import { RequireCap } from '@/components/admin/require-cap';
import { OrdersAdminView } from '@/components/admin/orders-admin-view';

export default function AdminOrdersPage() {
  return (
    <RequireCap cap="ops">
      <OrdersAdminView />
    </RequireCap>
  );
}
