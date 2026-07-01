/** Amounts are stored in paise. Render as ₹ with Indian digit grouping. */
export function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

/** Paise → whole rupees (number), for EMI math etc. */
export function toRupees(paise: number): number {
  return Math.round(paise / 100);
}
