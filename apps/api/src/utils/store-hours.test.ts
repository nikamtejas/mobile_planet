import { describe, expect, it } from 'vitest';
import { fmt12h, openStatus, parseHoursString, storeSlots, toMinutes } from './store-hours';
import type { WeeklyHours } from '@mobile-planet/types';

/** A UTC instant whose IST wall clock reads the given time on 2026-07-08 (a Wednesday). */
const istDate = (hhmm: string): Date => new Date(`2026-07-08T${hhmm}:00+05:30`);

const ALL_WEEK_10_TO_21: WeeklyHours = Array(7).fill({ open: '10:00', close: '21:00' }) as WeeklyHours;

describe('parseHoursString', () => {
  it('parses the seed-style "10am–9pm"', () => {
    const w = parseHoursString('10am–9pm');
    expect(w).not.toBeNull();
    expect(w![0]).toEqual({ open: '10:00', close: '21:00' });
    expect(w!.every((d) => d !== null)).toBe(true);
  });

  it('parses minutes and mixed case ("10:30 AM - 9 PM")', () => {
    const w = parseHoursString('10:30 AM - 9 PM');
    expect(w![3]).toEqual({ open: '10:30', close: '21:00' });
  });

  it('parses 24-hour ranges ("10:00-21:30")', () => {
    const w = parseHoursString('10:00-21:30');
    expect(w![5]).toEqual({ open: '10:00', close: '21:30' });
  });

  it('parses a weekly-off day ("11am to 9pm · Mon closed")', () => {
    const w = parseHoursString('11am to 9pm · Mon closed');
    expect(w![1]).toBeNull(); // Monday
    expect(w![2]).toEqual({ open: '11:00', close: '21:00' });
  });

  it('returns null for unparseable text and empty input', () => {
    expect(parseHoursString('call for hours')).toBeNull();
    expect(parseHoursString()).toBeNull();
    expect(parseHoursString('9pm-10am')).toBeNull(); // inverted range
  });
});

describe('openStatus', () => {
  it('reports open with the closing time during opening hours', () => {
    const s = openStatus(ALL_WEEK_10_TO_21, istDate('14:00'));
    expect(s).toEqual({ openNow: true, label: 'Open now · closes 9:00 PM' });
  });

  it('reports "opens today" before opening time', () => {
    const s = openStatus(ALL_WEEK_10_TO_21, istDate('08:30'));
    expect(s).toEqual({ openNow: false, label: 'Opens 10:00 AM today' });
  });

  it('points to tomorrow after closing time', () => {
    const s = openStatus(ALL_WEEK_10_TO_21, istDate('21:30'));
    expect(s.openNow).toBe(false);
    expect(s.label).toBe('Closed · opens tomorrow 10:00 AM');
  });

  it('skips a weekly-off day when finding the next opening', () => {
    const weekly = parseHoursString('10am-9pm, Thu closed')!; // 8 Jul 2026 is a Wednesday
    const s = openStatus(weekly, istDate('22:00'));
    expect(s.openNow).toBe(false);
    expect(s.label).toBe('Closed · opens Fri 10:00 AM');
  });
});

describe('storeSlots', () => {
  it('clips windows to the store hours and starts an hour after opening', () => {
    const slots = storeSlots(ALL_WEEK_10_TO_21, istDate('12:00'), 1);
    // 10:00 open → windows 11–1, 1–3, 3–5, 5–7, 7–9.
    expect(slots).toHaveLength(5);
    expect(slots[0]).toMatch(/9 Jul · 11:00 AM – 1:00 PM$/);
    expect(slots[4]).toMatch(/7:00 PM – 9:00 PM$/);
  });

  it('skips closed days entirely', () => {
    const weekly = parseHoursString('10am-9pm, Thu closed')!;
    const slots = storeSlots(weekly, istDate('12:00'), 2); // Thu 9 Jul (closed) + Fri 10 Jul
    expect(slots.some((s) => s.includes('9 Jul'))).toBe(false);
    expect(slots.some((s) => s.includes('10 Jul'))).toBe(true);
  });

  it('yields nothing for a store with short hours that fit no window', () => {
    const weekly = Array(7).fill({ open: '10:00', close: '12:00' }) as WeeklyHours;
    expect(storeSlots(weekly, istDate('12:00'), 3)).toHaveLength(0);
  });
});

describe('helpers', () => {
  it('converts between HH:mm and 12-hour labels', () => {
    expect(toMinutes('21:15')).toBe(1275);
    expect(fmt12h(1275)).toBe('9:15 PM');
    expect(fmt12h(0)).toBe('12:00 AM');
    expect(fmt12h(720)).toBe('12:00 PM');
  });
});
