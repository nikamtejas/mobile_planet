import type { Metadata } from 'next';
import { OrderView } from '@/components/order/order-view';

export const metadata: Metadata = { title: 'Order', robots: { index: false, follow: false } };

export default async function OrderPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return <OrderView orderId={id} />;
}
