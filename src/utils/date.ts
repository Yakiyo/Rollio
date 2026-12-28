import type { Weekday } from '@/types/models';

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const LONG_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a Date into a local YYYY-MM-DD key using local calendar components.
 * Never uses UTC ISO slicing so midnight/timezone offsets cannot shift the date.
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Parses a local YYYY-MM-DD key into a Date at local midnight.
 */
export function parseLocalDateKey(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid local date key: "${dateKey}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    throw new Error(`Out-of-range local date key: "${dateKey}"`);
  }
  return parsed;
}

/**
 * Returns a new Date shifted by the given number of local calendar days.
 */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Combines a local YYYY-MM-DD date key and 24h HH:MM string into a local Date.
 */
export function combineLocalDateAndTime(dateKey: string, timeHHMM: string): Date {
  const base = parseLocalDateKey(dateKey);
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeHHMM);
  if (!match) {
    throw new Error(`Invalid HH:MM time string: "${timeHHMM}"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Out-of-range HH:MM time string: "${timeHHMM}"`);
  }
  base.setHours(hours, minutes, 0, 0);
  return base;
}

/**
 * Formats a 24h HH:MM string into 12-hour time (e.g. "17:30" -> "5:30 PM").
 */
export function formatTime12h(timeHHMM: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeHHMM);
  if (!match) {
    return timeHHMM;
  }
  const hours24 = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours24 < 0 || hours24 > 23 || minutes < 0 || minutes > 59) {
    return timeHHMM;
  }
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${pad2(minutes)} ${period}`;
}

/**
 * Formats an ISO timestamp string into local 12-hour time (e.g. "5:32 PM").
 */
export function formatTimestampTime12h(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const hours = pad2(parsed.getHours());
  const minutes = pad2(parsed.getMinutes());
  return formatTime12h(`${hours}:${minutes}`);
}

/**
 * Completion time to store for a class marked now: the current instant when the
 * class is today, or null when backfilling, since the real time is unknown.
 */
export function completionTimestampFor(dateKey: string, now: Date = new Date()): string | null {
  return dateKey === toLocalDateKey(now) ? now.toISOString() : null;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function getMonthLabel(monthIndex: number, short = false): string {
  return short ? MONTHS[monthIndex].slice(0, 3) : MONTHS[monthIndex];
}

export function getWeekdayLabel(day: Weekday, short = true): string {
  return short ? SHORT_WEEKDAYS[day] : LONG_WEEKDAYS[day];
}

export interface CalendarGridCell {
  dateKey: string;
  day: number;
  inMonth: boolean;
  dayOfWeek: Weekday;
}

/**
 * Generates a Sunday-first monthly calendar grid (28, 35, or 42 cells) for the given
 * year and 0-based monthIndex (0 = January, 11 = December).
 */
export function getMonthGrid(year: number, monthIndex: number): CalendarGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const gridStart = addDays(firstOfMonth, -startOffset);
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const cellDate = addDays(gridStart, i);
    cells.push({
      dateKey: toLocalDateKey(cellDate),
      day: cellDate.getDate(),
      inMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      dayOfWeek: cellDate.getDay() as Weekday,
    });
  }

  return cells;
}

/** Formats a date key for headings, e.g. "Mon, 14 December". */
export function formatDayLabel(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return `${getWeekdayLabel(date.getDay() as Weekday)}, ${date.getDate()} ${getMonthLabel(date.getMonth())}`;
}
