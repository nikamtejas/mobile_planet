import { RequireCap } from '@/components/admin/require-cap';
import { ReviewsAdminView } from '@/components/admin/reviews-admin-view';

export default function AdminReviewsPage() {
  return (
    <RequireCap cap="catalog">
      <ReviewsAdminView />
    </RequireCap>
  );
}
