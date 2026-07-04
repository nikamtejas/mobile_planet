import type { WeeklyHours } from '@mobile-planet/types';

/** Store hours are wall-clock IST; India has no DST so a fixed offset is safe. */
const IST_OFFSET_MIN = 330;

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** IST weekday (0 = Sunday) and minutes-since-midnight for a UTC instant. */
export function istNow(now: Date): { day: number; minutes: number } {
  const ist = new Date(now.getTime() + IST_OFFSET_MIN * 60_000);
  return { day: ist.getUTCDay(), minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
}

export function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** "21:15" → "9:15 PM", "10:00" → "10:00 AM". */
export function fmt12h(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/**
 * Best-effort parse of the free-text `hours` strings admins already enter
 * ("10am–9pm", "10:30 AM - 9 PM", "10:00-21:00", "11am to 9pm · Mon closed")
 * into weekly hours. Returns null when no time range can be recognised.
 */
export function parseHoursString(text?: string): WeeklyHours | null {
  if (!text) return null;
  const t = text.toLowerCase().replace(/[–—]/g, '-').replace(/\s+to\s+/g, '-');

  const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!m) return null;
  const [, h1s, m1s, mer1, h2s, m2s, mer2] = m;
  let h1 = Number(h1s);
  let h2 = Number(h2s);
  const min1 = Number(m1s ?? 0);
  const min2 = Number(m2s ?? 0);

  if (mer1 || mer2) {
    // 12-hour style. A missing first meridiem means "am" for typical retail
    // openings ("10-9pm" → 10 AM); a missing second inherits sensibly.
    const first = mer1 ?? (h1 <= 12 ? 'am' : undefined);
    const second = mer2 ?? 'pm';
    if (first === 'pm' && h1 !== 12) h1 += 12;
    if (first === 'am' && h1 === 12) h1 = 0;
    if (second === 'pm' && h2 !== 12) h2 += 12;
    if (second === 'am' && h2 === 12) h2 = 0;
  }
  // else: 24-hour style ("10:00-21:00") — hours are already 0–23.

  const open = h1 * 60 + min1;
  const close = h2 * 60 + min2;
  if (close <= open || h1 > 23 || h2 > 23) return null;

  const openStr = `${String(h1).padStart(2, '0')}:${String(min1).padStart(2, '0')}`;
  const closeStr = `${String(h2).padStart(2, '0')}:${String(min2).padStart(2, '0')}`;

  // Weekly-off day: "sun closed", "closed sun", "mon off".
  const closedDays = new Set<number>();
  DAY_NAMES.forEach((name, i) => {
    const d = name.toLowerCase();
    if (new RegExp(`(closed|off)[^a-z]*${d}|${d}[a-z]*[^a-z]*(closed|off)`).test(t)) {
      closedDays.add(i);
    }
  });

  return DAY_NAMES.map((_, i) =>
    closedDays.has(i) ? null : { open: openStr, close: closeStr },
  ) as WeeklyHours;
}

/** Live status for the store card: open right now, and when that changes. */
export function openStatus(
  weekly: WeeklyHours,
  now = new Date(),
): { openNow: boolean; label: string } {
  const { day, minutes } = istNow(now);
  const today = weekly[day];
  if (today) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    if (minutes >= open && minutes < close) {
      return { openNow: true, label: `Open now · closes ${fmt12h(close)}` };
    }
    if (minutes < open) return { openNow: false, label: `Opens ${fmt12h(open)} today` };
  }
  // Closed for the day (or a weekly off) — find the next opening.
  for (let d = 1; d <= 7; d++) {
    const next = weekly[(day + d) % 7];
    if (next) {
      const when = d === 1 ? 'tomorrow' : DAY_NAMES[(day + d) % 7];
      return { openNow: false, label: `Closed · opens ${when} ${fmt12h(toMinutes(next.open))}` };
    }
  }
  return { openNow: false, label: 'Closed' };
}

/** IST date label matching the slot format: "Sat, 5 Jul". */
function dayLabel(base: Date, daysAhead: number): string {
  const d = new Date(base.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Appointment windows for the next `days` days (starting tomorrow, so the
 * store can prepare), clipped to the store's opening hours: 2-hour windows
 * from opening to closing time, skipping weekly-off days.
 */
export function storeSlots(weekly: WeeklyHours, now = new Date(), days = 5): string[] {
  const { day } = istNow(now);
  const slots: string[] = [];
  for (let d = 1; d <= days; d++) {
    const hours = weekly[(day + d) % 7];
    if (!hours) continue;
    const open = toMinutes(hours.open);
    const close = toMinutes(hours.close);
    const label = dayLabel(now, d);
    // First window starts an hour after opening (staff set-up), last must
    // still fit fully before closing.
    for (let start = open + 60; start + 120 <= close; start += 120) {
      slots.push(`${label} · ${fmt12h(start)} – ${fmt12h(start + 120)}`);
    }
  }
  return slots;
}
