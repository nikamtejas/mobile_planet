/** Normalize any accepted Indian mobile format to E.164 `+91XXXXXXXXXX`. */
export function normalizeMobile(input: string): string {
  const digits = input.replace(/\D/g, '');
  return `+91${digits.slice(-10)}`;
}

/** True if `input` is a valid Indian mobile (10 digits starting 6-9, optional +91). */
export function isValidIndianMobile(input: string): boolean {
  return /^(\+?91)?[6-9]\d{9}$/.test(input.trim());
}
