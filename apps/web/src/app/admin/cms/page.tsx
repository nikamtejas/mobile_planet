import { RequireCap } from '@/components/admin/require-cap';
import { CmsAdminView } from '@/components/admin/cms-admin-view';

export default function AdminCmsPage() {
  return (
    <RequireCap cap="catalog">
      <CmsAdminView />
    </RequireCap>
  );
}
