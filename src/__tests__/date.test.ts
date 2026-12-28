import { describe, expect, test } from '@jest/globals';
import {
  completionTimestampFor,
  addDays,
  combineLocalDateAndTime,
  formatTime12h,
  formatTimestampTime12h,
  getMonthGrid,
  getWeekdayLabel,
  parseLocalDateKey,
  toLocalDateKey,
} from '@/utils/date';

describe('date utilities', () => {
  test('toLocalDateKey uses local calendar date near midnight', () => {
    // 00:15 local time should still be the local date regardless of UTC offset
    const localEarlyMorning = new Date(2026, 2, 15, 0, 15, 0, 0);
    expect(toLocalDateKey(localEarlyMorning)).toBe('2026-03-15');

    const localLateNight = new Date(2026, 11, 31, 23, 59, 59, 999);
    expect(toLocalDateKey(localLateNight)).toBe('2026-12-31');
  });

  test('parseLocalDateKey parses YYYY-MM-DD at local midnight', () => {
    const parsed = parseLocalDateKey('2026-07-04');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(6);
    expect(parsed.getDate()).toBe(4);
    expect(parsed.getHours()).toBe(0);
    expect(parsed.getMinutes()).toBe(0);
  });

  test('parseLocalDateKey throws on invalid or rolled-over input', () => {
    expect(() => parseLocalDateKey('2026/07/04')).toThrow();
    expect(() => parseLocalDateKey('invalid')).toThrow();
    expect(() => parseLocalDateKey('2026-02-30')).toThrow();
    expect(() => parseLocalDateKey('2026-02-31')).toThrow();
    expect(() => parseLocalDateKey('2026-13-01')).toThrow();
  });

  test('addDays handles month and year boundaries', () => {
    const jan30 = parseLocalDateKey('2026-01-30');
    expect(toLocalDateKey(addDays(jan30, 3))).toBe('2026-02-02');
    expect(toLocalDateKey(addDays(jan30, -30))).toBe('2025-12-31');
  });

  test('combineLocalDateAndTime creates local Date with expected HH:MM and validates input', () => {
    const combined = combineLocalDateAndTime('2026-05-10', '17:45');
    expect(toLocalDateKey(combined)).toBe('2026-05-10');
    expect(combined.getHours()).toBe(17);
    expect(combined.getMinutes()).toBe(45);
    expect(combined.getSeconds()).toBe(0);

    expect(() => combineLocalDateAndTime('2026-05-10', '24:00')).toThrow();
    expect(() => combineLocalDateAndTime('2026-05-10', '12:60')).toThrow();
    expect(() => combineLocalDateAndTime('2026-05-10', 'bad')).toThrow();
  });

  test('formatTime12h formats 24h strings accurately', () => {
    expect(formatTime12h('00:05')).toBe('12:05 AM');
    expect(formatTime12h('09:30')).toBe('9:30 AM');
    expect(formatTime12h('12:00')).toBe('12:00 PM');
    expect(formatTime12h('17:45')).toBe('5:45 PM');
    expect(formatTime12h('23:59')).toBe('11:59 PM');
  });

  test('formatTimestampTime12h formats valid ISO timestamp and handles invalid', () => {
    const localTime = new Date(2026, 4, 10, 18, 7, 0, 0);
    expect(formatTimestampTime12h(localTime.toISOString())).toBe('6:07 PM');
    expect(formatTimestampTime12h('not-a-date')).toBe('');
  });

  test('getWeekdayLabel returns short and long labels', () => {
    expect(getWeekdayLabel(0)).toBe('Sun');
    expect(getWeekdayLabel(6)).toBe('Sat');
    expect(getWeekdayLabel(3, false)).toBe('Wednesday');
  });

  test('getMonthGrid generates Sunday-first grid with accurate inMonth flags', () => {
    // December 2026: Dec 1 is Tuesday (dayOfWeek = 2), 31 days -> 35 cells
    const dec2026 = getMonthGrid(2026, 11);
    expect(dec2026.length % 7).toBe(0);
    expect(dec2026[0]).toEqual({
      dateKey: '2026-11-29',
      day: 29,
      inMonth: false,
      dayOfWeek: 0,
    });
    const inMonthCells = dec2026.filter((c) => c.inMonth);
    expect(inMonthCells).toHaveLength(31);
    expect(inMonthCells[0].dateKey).toBe('2026-12-01');
    expect(inMonthCells[30].dateKey).toBe('2026-12-31');

    // February 2026: Feb 1 is Sunday, 28 days -> 28 cells (4 rows)
    const feb2026 = getMonthGrid(2026, 1);
    expect(feb2026).toHaveLength(28);
    expect(feb2026.every((c) => c.inMonth)).toBe(true);

    // May 2026: May 1 is Friday (dayOfWeek = 5), 31 days -> 42 cells (6 rows)
    const may2026 = getMonthGrid(2026, 4);
    expect(may2026).toHaveLength(42);
    expect(may2026.filter((c) => c.inMonth)).toHaveLength(31);
  });

  test('completionTimestampFor records a time only for classes marked the same day', () => {
    const now = new Date(2026, 11, 14, 17, 32);
    expect(completionTimestampFor('2026-12-14', now)).toBe(now.toISOString());
    expect(completionTimestampFor('2026-12-13', now)).toBeNull();
  });
});
