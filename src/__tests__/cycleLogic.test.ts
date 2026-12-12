import { describe, expect, test } from '@jest/globals';
import {
  buildNotificationIdentifier,
  computeCycleStats,
  computeDefaultTarget,
  computeNotificationPlan,
  getScheduledEndTimeForDate,
  selectOverflowRecordIds,
} from '@/domain/cycleLogic';
import type { AttendanceRecord, Tuition } from '@/types/models';

function makeTuition(overrides: Partial<Tuition> = {}): Tuition {
  return {
    id: 't-1',
    name: 'Math',
    color: '#2563EB',
    targetClasses: 16,
    currentCycle: 1,
    scheduleMode: 'uniform',
    uniformEndTime: '17:00',
    reminderEnabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    schedules: [
      { tuitionId: 't-1', dayOfWeek: 0, endTime: '17:00' }, // Sun
      { tuitionId: 't-1', dayOfWeek: 2, endTime: '17:00' }, // Tue
      { tuitionId: 't-1', dayOfWeek: 4, endTime: '17:00' }, // Thu
      { tuitionId: 't-1', dayOfWeek: 6, endTime: '17:00' }, // Sat
    ],
    ...overrides,
  };
}

function makeRecord(overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: 1,
    tuitionId: 't-1',
    cycleNumber: 1,
    date: '2026-12-01',
    status: 'attended',
    completedAt: '2026-12-01T11:00:00.000Z',
    source: 'quick_button',
    ...overrides,
  };
}

describe('cycleLogic', () => {
  test('computeDefaultTarget multiplies weekly days by 4', () => {
    expect(computeDefaultTarget(0)).toBe(0);
    expect(computeDefaultTarget(2)).toBe(8);
    expect(computeDefaultTarget(4)).toBe(16);
  });

  test('computeCycleStats counts only current cycle and detects completion and overflow', () => {
    const records: AttendanceRecord[] = [
      makeRecord({ id: 1, cycleNumber: 1, date: '2026-11-01', status: 'attended' }),
      makeRecord({ id: 2, cycleNumber: 2, date: '2026-12-01', status: 'attended' }),
      makeRecord({ id: 3, cycleNumber: 2, date: '2026-12-02', status: 'missed', completedAt: null }),
      makeRecord({ id: 4, cycleNumber: 2, date: '2026-12-03', status: 'attended' }),
      makeRecord({ id: 5, cycleNumber: 2, date: '2026-12-04', status: 'attended' }),
    ];

    const stats = computeCycleStats(records, 2, 2);
    expect(stats).toEqual({
      attendedCount: 3,
      missedCount: 1,
      targetClasses: 2,
      isComplete: true,
      overflowCount: 1,
      progressRatio: 1,
    });
  });

  test('selectOverflowRecordIds picks newest attended rows in current cycle', () => {
    const records: AttendanceRecord[] = [
      makeRecord({ id: 10, cycleNumber: 1, date: '2026-12-01', status: 'attended' }),
      makeRecord({ id: 11, cycleNumber: 1, date: '2026-12-03', status: 'attended' }),
      makeRecord({ id: 12, cycleNumber: 1, date: '2026-12-05', status: 'missed', completedAt: null }),
      makeRecord({ id: 13, cycleNumber: 1, date: '2026-12-07', status: 'attended' }),
      makeRecord({ id: 14, cycleNumber: 1, date: '2026-12-09', status: 'attended' }),
    ];

    expect(selectOverflowRecordIds(records, 1, 2)).toEqual([14, 13]);
    expect(selectOverflowRecordIds(records, 1, 4)).toEqual([]);
    expect(selectOverflowRecordIds(records, 1, 0)).toEqual([]);
    expect(selectOverflowRecordIds(records, 1, -1)).toEqual([]);
  });

  test('getScheduledEndTimeForDate respects uniform vs custom schedule modes', () => {
    const uniformTuition = makeTuition({
      scheduleMode: 'uniform',
      uniformEndTime: '18:30',
      schedules: [{ tuitionId: 't-1', dayOfWeek: 1, endTime: '16:00' }],
    });
    const customTuition = makeTuition({
      scheduleMode: 'custom',
      uniformEndTime: '18:30',
      schedules: [
        { tuitionId: 't-1', dayOfWeek: 1, endTime: '16:00' },
        { tuitionId: 't-1', dayOfWeek: 3, endTime: '19:15' },
      ],
    });

    const monday = new Date(2026, 11, 7); // Mon
    const tuesday = new Date(2026, 11, 8); // Tue
    const wednesday = new Date(2026, 11, 9); // Wed

    expect(getScheduledEndTimeForDate(uniformTuition, monday)).toBe('18:30');
    expect(getScheduledEndTimeForDate(uniformTuition, tuesday)).toBeNull();
    expect(getScheduledEndTimeForDate(customTuition, monday)).toBe('16:00');
    expect(getScheduledEndTimeForDate(customTuition, wednesday)).toBe('19:15');
  });

  test('computeNotificationPlan skips past times, marked dates, disabled reminders, and caps at 56', () => {
    // Saturday Dec 12, 2026 at 17:30 local time
    const now = new Date(2026, 11, 12, 17, 30, 0, 0);

    const t1 = makeTuition({
      id: 't-1',
      name: 'Morning Physics',
      scheduleMode: 'uniform',
      uniformEndTime: '17:00', // Already passed on Dec 12
      schedules: [
        { tuitionId: 't-1', dayOfWeek: 6, endTime: '17:00' }, // Sat Dec 12 (past)
        { tuitionId: 't-1', dayOfWeek: 0, endTime: '17:00' }, // Sun Dec 13 (marked) & Sun Dec 20 (upcoming)
      ],
    });

    const t2 = makeTuition({
      id: 't-2',
      name: 'Evening Chem',
      scheduleMode: 'uniform',
      uniformEndTime: '19:00', // Still upcoming on Dec 12
      schedules: [{ tuitionId: 't-2', dayOfWeek: 6, endTime: '19:00' }],
    });

    const disabledTuition = makeTuition({
      id: 't-3',
      name: 'Disabled',
      reminderEnabled: false,
      schedules: [{ tuitionId: 't-3', dayOfWeek: 6, endTime: '20:00' }],
    });

    const attendanceRecords: AttendanceRecord[] = [
      makeRecord({ id: 1, tuitionId: 't-1', date: '2026-12-13', status: 'attended' }),
    ];

    const plan = computeNotificationPlan({
      tuitions: [t1, t2, disabledTuition],
      attendanceRecords,
      now,
      windowDays: 14,
      maxCount: 56,
    });

    expect(plan.map((p) => p.identifier)).toEqual([
      buildNotificationIdentifier('t-2', '2026-12-12'),
      buildNotificationIdentifier('t-1', '2026-12-19'),
      buildNotificationIdentifier('t-2', '2026-12-19'),
      buildNotificationIdentifier('t-1', '2026-12-20'),
    ]);

    // Verify chronological ordering
    for (let i = 1; i < plan.length; i += 1) {
      expect(plan[i].triggerDate.getTime()).toBeGreaterThanOrEqual(
        plan[i - 1].triggerDate.getTime()
      );
    }
  });

  test('computeNotificationPlan enforces 56-item cap across many tuitions', () => {
    const now = new Date(2026, 11, 12, 8, 0, 0, 0);
    const allDays = [0, 1, 2, 3, 4, 5, 6] as const;

    const manyTuitions: Tuition[] = Array.from({ length: 6 }, (_, idx) =>
      makeTuition({
        id: `t-${idx}`,
        name: `Tuition ${idx}`,
        uniformEndTime: `1${idx}:00`,
        schedules: allDays.map((dayOfWeek) => ({
          tuitionId: `t-${idx}`,
          dayOfWeek,
          endTime: `1${idx}:00`,
        })),
      })
    );

    const plan = computeNotificationPlan({
      tuitions: manyTuitions,
      attendanceRecords: [],
      now,
    });

    // 6 tuitions * 14 days = 84 occurrences, capped at 56
    expect(plan).toHaveLength(56);
  });

  test('computeCycleStats handles empty records, zero target, and exact completion', () => {
    expect(computeCycleStats([], 1, 16)).toEqual({
      attendedCount: 0,
      missedCount: 0,
      targetClasses: 16,
      isComplete: false,
      overflowCount: 0,
      progressRatio: 0,
    });

    expect(computeCycleStats([makeRecord()], 1, 0)).toEqual({
      attendedCount: 1,
      missedCount: 0,
      targetClasses: 0,
      isComplete: false,
      overflowCount: 0,
      progressRatio: 0,
    });

    const exact = computeCycleStats(
      [
        makeRecord({ id: 1, date: '2026-12-01' }),
        makeRecord({ id: 2, date: '2026-12-02' }),
      ],
      1,
      2
    );
    expect(exact.isComplete).toBe(true);
    expect(exact.overflowCount).toBe(0);
    expect(exact.progressRatio).toBe(1);
  });

  test('selectOverflowRecordIds breaks ties by completedAt then id descending', () => {
    const records: AttendanceRecord[] = [
      makeRecord({ id: 1, date: '2026-12-01', completedAt: '2026-12-01T10:00:00.000Z' }),
      makeRecord({ id: 2, date: '2026-12-01', completedAt: '2026-12-01T12:00:00.000Z' }),
      makeRecord({ id: 3, date: '2026-12-01', completedAt: '2026-12-01T12:00:00.000Z' }),
    ];
    expect(selectOverflowRecordIds(records, 1, 1)).toEqual([3, 2]);
  });

  test('computeNotificationPlan skips exact triggerDate === now and handles empty tuitions', () => {
    const now = new Date(2026, 11, 12, 17, 0, 0, 0); // Sat Dec 12 17:00:00
    const tuition = makeTuition({
      id: 't-exact',
      uniformEndTime: '17:00',
      schedules: [{ tuitionId: 't-exact', dayOfWeek: 6, endTime: '17:00' }],
    });

    const plan = computeNotificationPlan({
      tuitions: [tuition],
      attendanceRecords: [],
      now,
    });
    // Dec 12 at 17:00 === now is skipped; Dec 19 at 17:00 is included
    expect(plan.map((p) => p.date)).toEqual(['2026-12-19']);
    expect(computeNotificationPlan({ tuitions: [], attendanceRecords: [], now })).toEqual([]);
    expect(
      computeNotificationPlan({ tuitions: [tuition], attendanceRecords: [], now, windowDays: 0 })
    ).toEqual([]);
  });

  test('computeNotificationPlan uses per-day endTime when scheduleMode is custom', () => {
    const now = new Date(2026, 11, 12, 8, 0, 0, 0); // Sat Dec 12 08:00
    const customTuition = makeTuition({
      id: 't-custom',
      scheduleMode: 'custom',
      uniformEndTime: '22:00',
      schedules: [
        { tuitionId: 't-custom', dayOfWeek: 6, endTime: '15:30' }, // Sat
        { tuitionId: 't-custom', dayOfWeek: 0, endTime: '18:45' }, // Sun
      ],
    });

    const plan = computeNotificationPlan({
      tuitions: [customTuition],
      attendanceRecords: [],
      now,
      windowDays: 2,
    });

    expect(plan.map((p) => ({ date: p.date, time: p.scheduledEndTime }))).toEqual([
      { date: '2026-12-12', time: '15:30' },
      { date: '2026-12-13', time: '18:45' },
    ]);
  });
});
