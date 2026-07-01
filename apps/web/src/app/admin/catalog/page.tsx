import { RequireCap } from '@/components/admin/require-cap';
import { CatalogAdminView } from '@/components/admin/catalog-admin-view';

export default function AdminCatalogPage() {
  return (
    <RequireCap cap="catalog">
      <CatalogAdminView />
    </RequireCap>
  );
}
