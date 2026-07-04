/** Amounts are stored in paise. Render as ₹ with Indian digit grouping. */
export function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

/** Paise → whole rupees (number), for EMI math etc. */
export function toRupees(paise: number): number {
  return Math.round(paise / 100);
}

/** "iPhone 13 ×2 + 1 more" — lead with what was bought, not the order id. */
export function orderItemsLabel(items: { title: string; qty: number }[]): string {
  const first = items[0];
  if (!first) return 'No items';
  const extra = items.length - 1;
  return `${first.title}${first.qty > 1 ? ` ×${first.qty}` : ''}${extra > 0 ? ` + ${extra} more` : ''}`;
}
