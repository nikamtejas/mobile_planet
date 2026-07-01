import { RequireCap } from '@/components/admin/require-cap';
import { CouponsAdminView } from '@/components/admin/coupons-admin-view';

export default function AdminCouponsPage() {
  return (
    <RequireCap cap="catalog">
      <CouponsAdminView />
    </RequireCap>
  );
}
