import {
  clearAttendance,
  getAttendanceForDate,
  restoreAttendance,
  upsertAttendance,
} from '@/db/attendanceRepo';
import {
  cancelOccurrenceNotification,
  reconcileScheduledNotifications,
} from '@/notifications/notificationService';
import type { AttendanceRecord, AttendanceSource, AttendanceStatus } from '@/types/models';
import { completionTimestampFor } from '@/utils/date';

/** A reversible change to one tuition's day. */
export interface AttendanceChange {
  tuitionId: string;
  date: string;
  previous: AttendanceRecord | null;
}

/**
 * Rebuilds the reminder queue. Attendance is already saved when this runs, so a
 * notification failure must not surface as a failed save.
 */
export async function syncReminders(): Promise<void> {
  try {
    await reconcileScheduledNotifications();
  } catch {
    // Rebuilt the next time the app comes to the foreground.
  }
}

/** Marks a day, or clears it when `status` is null. Returns what is needed to undo. */
export async function setAttendance(
  tuitionId: string,
  date: string,
  status: AttendanceStatus | null,
  source: AttendanceSource
): Promise<AttendanceChange> {
  const previous = await getAttendanceForDate(tuitionId, date);

  if (status === null) {
    await clearAttendance(tuitionId, date);
  } else {
    await upsertAttendance({
      tuitionId,
      date,
      status,
      completedAt: status === 'attended' ? completionTimestampFor(date) : null,
      source,
    });
    await cancelOccurrenceNotification(tuitionId, date);
  }

  await syncReminders();
  return { tuitionId, date, previous };
}

export async function undoAttendance(change: AttendanceChange): Promise<void> {
  if (change.previous) {
    await restoreAttendance(change.previous);
  } else {
    await clearAttendance(change.tuitionId, change.date);
  }
  await syncReminders();
}
