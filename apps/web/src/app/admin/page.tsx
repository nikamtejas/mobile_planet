import { RequireCap } from '@/components/admin/require-cap';
import { DashboardView } from '@/components/admin/dashboard-view';

export default function AdminDashboardPage() {
  return (
    <RequireCap cap="dashboard">
      <DashboardView />
    </RequireCap>
  );
}
