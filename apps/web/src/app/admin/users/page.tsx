import { RequireCap } from '@/components/admin/require-cap';
import { UsersAdminView } from '@/components/admin/users-admin-view';

export default function AdminUsersPage() {
  return (
    <RequireCap cap="admin">
      <UsersAdminView />
    </RequireCap>
  );
}
