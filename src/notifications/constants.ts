export { buildNotificationIdentifier } from '@/domain/cycleLogic';

export const ANDROID_CHANNEL_ID = 'attendance-reminders';
export const NOTIFICATION_CATEGORY_ID = 'ROLLIO_ATTENDANCE_CHECK';
export const ACTION_MARK_ATTENDED = 'MARK_ATTENDED';
export const ACTION_MARK_MISSED = 'MARK_MISSED';
export const BACKGROUND_NOTIFICATION_TASK = 'ROLLIO_BACKGROUND_NOTIFICATION_TASK';
export const ROLLIO_NOTIFICATION_PREFIX = 'tuition:';

export interface ReminderNotificationData {
  tuitionId: string;
  tuitionName: string;
  date: string;
  scheduledEndTime: string;
}
