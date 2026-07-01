import type { ServiceabilityDto } from '@mobile-planet/types';

/** Stubbed courier serviceability — deterministic from the pincode until a real API is wired. */
export function checkServiceability(pincode: string): ServiceabilityDto {
  if (!/^\d{6}$/.test(pincode)) {
    return { pincode, serviceable: false, etaDays: 0, cod: false };
  }
  const sum = pincode.split('').reduce((a, d) => a + Number(d), 0);
  return {
    pincode,
    serviceable: true,
    etaDays: 2 + (sum % 4), // 2–5 days
    cod: sum % 3 !== 0,
  };
}
