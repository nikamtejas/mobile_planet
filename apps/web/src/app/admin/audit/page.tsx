import { RequireCap } from '@/components/admin/require-cap';
import { AuditAdminView } from '@/components/admin/audit-admin-view';

export default function AdminAuditPage() {
  return (
    <RequireCap cap="admin">
      <AuditAdminView />
    </RequireCap>
  );
}
