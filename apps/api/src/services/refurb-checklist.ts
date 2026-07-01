import type { RefurbCheckItem, RefurbGrade } from '@mobile-planet/types';

/** Canonical 40-point inspection checklist (label + category). */
const ITEMS: { category: string; label: string }[] = [
  { category: 'Display', label: 'Screen brightness uniform' },
  { category: 'Display', label: 'No dead pixels' },
  { category: 'Display', label: 'Touch response across panel' },
  { category: 'Display', label: 'No LCD lines / burn-in' },
  { category: 'Display', label: 'Oleophobic coating intact' },
  { category: 'Display', label: 'Auto-brightness / true-tone' },
  { category: 'Body', label: 'Frame free of major dents' },
  { category: 'Body', label: 'Back panel intact' },
  { category: 'Body', label: 'Buttons aligned' },
  { category: 'Body', label: 'SIM tray fits' },
  { category: 'Body', label: 'Ports clean' },
  { category: 'Battery', label: 'Battery health verified' },
  { category: 'Battery', label: 'Charging speed nominal' },
  { category: 'Battery', label: 'No excess heat under load' },
  { category: 'Charging', label: 'Wired charging port' },
  { category: 'Charging', label: 'Wireless charging' },
  { category: 'Charging', label: 'Charger output test' },
  { category: 'Cameras', label: 'Rear main camera' },
  { category: 'Cameras', label: 'Ultra-wide camera' },
  { category: 'Cameras', label: 'Telephoto / zoom' },
  { category: 'Cameras', label: 'Front camera' },
  { category: 'Cameras', label: 'Flash / torch' },
  { category: 'Audio', label: 'Earpiece' },
  { category: 'Audio', label: 'Loudspeaker' },
  { category: 'Audio', label: 'Microphones' },
  { category: 'Audio', label: 'Vibration motor' },
  { category: 'Connectivity', label: 'Wi-Fi' },
  { category: 'Connectivity', label: 'Bluetooth' },
  { category: 'Connectivity', label: 'Mobile data (4G/5G)' },
  { category: 'Connectivity', label: 'GPS lock' },
  { category: 'Connectivity', label: 'NFC' },
  { category: 'Sensors', label: 'Fingerprint / Face unlock' },
  { category: 'Sensors', label: 'Proximity sensor' },
  { category: 'Sensors', label: 'Accelerometer' },
  { category: 'Sensors', label: 'Gyroscope' },
  { category: 'Software', label: 'Factory reset performed' },
  { category: 'Software', label: 'Latest supported OS' },
  { category: 'Software', label: 'Activation lock removed' },
  { category: 'Software', label: 'IMEI clean (not blacklisted)' },
  { category: 'Software', label: 'No account locks' },
];

// Cosmetic checks that may fail for lower grades (function still fine).
const COSMETIC_FAILS_B = ['Oleophobic coating intact'];
const COSMETIC_FAILS_C = ['Oleophobic coating intact', 'Frame free of major dents', 'Back panel intact'];

/** Build the 40-point checklist for a grade (all pass for A; minor cosmetic fails for B/C). */
export function buildRefurbChecklist(grade: RefurbGrade): RefurbCheckItem[] {
  const fails = grade === 'C' ? COSMETIC_FAILS_C : grade === 'B' ? COSMETIC_FAILS_B : [];
  return ITEMS.map((i) => ({ category: i.category, label: i.label, ok: !fails.includes(i.label) }));
}

export const REFURB_CHECK_COUNT = ITEMS.length;
