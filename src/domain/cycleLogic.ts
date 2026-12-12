import type {
  AttendanceRecord,
  CycleStats,
  PlannedNotification,
  Tuition,
  Weekday,
} from '@/types/models';
import { addDays, combineLocalDateAndTime, toLocalDateKey } from '@/utils/date';

export const DEFAULT_WEEKS_PER_CYCLE = 4;
export const ROLLING_NOTIFICATION_DAYS = 14;
export const MAX_SCHEDULED_NOTIFICATIONS = 56;

/**
 * Computes the smart default monthly class target from weekly frequency.
 * Example: 4 days/week -> 16 classes, 2 days/week -> 8 classes.
 */
export function computeDefaultTarget(daysPerWeek: number): number {
  if (daysPerWeek <= 0) {
    return 0;
  }
  return Math.floor(daysPerWeek) * DEFAULT_WEEKS_PER_CYCLE;
}

/**
 * Computes progress and completion state for a tuition's active cycle.
 * Cycles never auto-reset; overflowCount captures classes taught beyond target.
 */
export function computeCycleStats(
  records: AttendanceRecord[],
  currentCycle: number,
  targetClasses: number
): CycleStats {
  let attendedCount = 0;
  let missedCount = 0;

  for (const record of records) {
    if (record.cycleNumber !== currentCycle) {
      continue;
    }
    if (record.status === 'attended') {
      attendedCount += 1;
    } else if (record.status === 'missed') {
      missedCount += 1;
    }
  }

  const safeTarget = Math.max(0, targetClasses);
  const isComplete = safeTarget > 0 && attendedCount >= safeTarget;
  const overflowCount = safeTarget > 0 ? Math.max(0, attendedCount - safeTarget) : 0;
  const progressRatio = safeTarget > 0 ? Math.min(1, attendedCount / safeTarget) : 0;

  return {
    attendedCount,
    missedCount,
    targetClasses: safeTarget,
    isComplete,
    overflowCount,
    progressRatio,
  };
}

/**
 * Selects the IDs of the newest `overflowCount` attended records in `currentCycle`
 * to carry over into the next cycle when the user chooses overflow carryover.
 */
export function selectOverflowRecordIds(
  records: AttendanceRecord[],
  currentCycle: number,
  targetClasses: number
): number[] {
  if (targetClasses <= 0) {
    return [];
  }
  const attendedInCycle = records.filter(
    (record) => record.cycleNumber === currentCycle && record.status === 'attended'
  );
  const overflowCount = Math.max(0, attendedInCycle.length - targetClasses);
  if (overflowCount === 0) {
    return [];
  }

  const sortedNewestFirst = [...attendedInCycle].sort((a, b) => {
    if (a.date !== b.date) {
      return b.date.localeCompare(a.date);
    }
    const aCompleted = a.completedAt ?? '';
    const bCompleted = b.completedAt ?? '';
    if (aCompleted !== bCompleted) {
      return bCompleted.localeCompare(aCompleted);
    }
    return b.id - a.id;
  });

  return sortedNewestFirst.slice(0, overflowCount).map((record) => record.id);
}

/**
 * Returns the scheduled HH:MM end time if the tuition meets on `date`, or null.
 */
export function getScheduledEndTimeForDate(tuition: Tuition, date: Date): string | null {
  const dayOfWeek = date.getDay() as Weekday;
  const schedule = tuition.schedules.find((item) => item.dayOfWeek === dayOfWeek);
  if (!schedule) {
    return null;
  }

  if (tuition.scheduleMode === 'uniform' && tuition.uniformEndTime) {
    return tuition.uniformEndTime;
  }

  return schedule.endTime;
}

/**
 * Builds the deterministic notification identifier for a tuition occurrence.
 */
export function buildNotificationIdentifier(tuitionId: string, dateKey: string): string {
  return `tuition:${tuitionId}:${dateKey}`;
}

export interface ComputeNotificationPlanParams {
  tuitions: Tuition[];
  attendanceRecords: AttendanceRecord[];
  now?: Date;
  windowDays?: number;
  maxCount?: number;
}

/**
 * Computes the chronologically sorted, capped list of upcoming post-class
 * reminders across a rolling window (default 14 days, max 56 notifications).
 */
export function computeNotificationPlan({
  tuitions,
  attendanceRecords,
  now = new Date(),
  windowDays = ROLLING_NOTIFICATION_DAYS,
  maxCount = MAX_SCHEDULED_NOTIFICATIONS,
}: ComputeNotificationPlanParams): PlannedNotification[] {
  const markedOccurrences = new Set<string>();
  for (const record of attendanceRecords) {
    markedOccurrences.add(`${record.tuitionId}:${record.date}`);
  }

  const planned: PlannedNotification[] = [];
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  for (let offset = 0; offset < windowDays; offset += 1) {
    const candidateDate = addDays(todayLocal, offset);
    const dateKey = toLocalDateKey(candidateDate);

    for (const tuition of tuitions) {
      if (!tuition.reminderEnabled) {
        continue;
      }

      const endTime = getScheduledEndTimeForDate(tuition, candidateDate);
      if (!endTime) {
        continue;
      }

      if (markedOccurrences.has(`${tuition.id}:${dateKey}`)) {
        continue;
      }

      const triggerDate = combineLocalDateAndTime(dateKey, endTime);
      if (triggerDate.getTime() <= now.getTime()) {
        continue;
      }

      planned.push({
        identifier: buildNotificationIdentifier(tuition.id, dateKey),
        tuitionId: tuition.id,
        tuitionName: tuition.name,
        date: dateKey,
        scheduledEndTime: endTime,
        triggerDate,
      });
    }
  }

  planned.sort((a, b) => {
    const timeDiff = a.triggerDate.getTime() - b.triggerDate.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.identifier.localeCompare(b.identifier);
  });

  return planned.slice(0, Math.max(0, maxCount));
}
