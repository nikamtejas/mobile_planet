import { RequireCap } from '@/components/admin/require-cap';
import { StoresAdminView } from '@/components/admin/stores-admin-view';

export default function AdminStoresPage() {
  return (
    <RequireCap cap="catalog">
      <StoresAdminView />
    </RequireCap>
  );
}
