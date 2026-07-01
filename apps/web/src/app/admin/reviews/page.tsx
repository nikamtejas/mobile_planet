import type { Metadata } from 'next';
import { ReviewsAdminView } from '@/components/admin/reviews-admin-view';

export const metadata: Metadata = { title: 'Review moderation', robots: { index: false, follow: false } };

export default function AdminReviewsPage() {
  return <ReviewsAdminView />;
}
