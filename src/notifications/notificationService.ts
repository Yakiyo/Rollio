import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { listAllAttendance, upsertAttendance } from '@/db/attendanceRepo';
import { getTuitionById, listTuitions } from '@/db/tuitionRepo';
import { buildNotificationIdentifier, computeNotificationPlan } from '@/domain/cycleLogic';
import type { AttendanceStatus } from '@/types/models';
import { completionTimestampFor, formatTime12h } from '@/utils/date';
import {
  ACTION_MARK_ATTENDED,
  ACTION_MARK_MISSED,
  ANDROID_CHANNEL_ID,
  NOTIFICATION_CATEGORY_ID,
  ROLLIO_NOTIFICATION_PREFIX,
  type ReminderNotificationData,
} from './constants';

let reconcileInFlight: Promise<void> | null = null;

/**
 * Whether exact alarms were allowed when the queue was last fully synced, or
 * null if this process has not synced yet.
 */
let onTimeAtLastSync: boolean | null = null;

/**
 * Configures foreground notification presentation behavior.
 */
export function configureForegroundNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Creates the Android reminder channel and registers the Attended / Missed
 * quick-action notification category.
 */
export async function setupNotificationChannelAndCategory(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Class Reminders',
      importance: AndroidImportance.HIGH,
      // No `sound`: omitting it uses the system sound; 'default' is looked up as a custom file.
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
    });
  }

  await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORY_ID, [
    {
      identifier: ACTION_MARK_ATTENDED,
      buttonTitle: 'Attended',
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACTION_MARK_MISSED,
      buttonTitle: 'Missed',
      options: { opensAppToForeground: false },
    },
  ]);
}

/**
 * Checks and requests notification permissions if not yet granted.
 */
export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/**
 * Whether Android will deliver reminders at the class end time. Without the
 * "Alarms & reminders" permission it may hold them for up to an hour.
 */
export async function canRemindOnTime(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  return (await Notifications.getExactAlarmPermissionsAsync()).granted;
}

/**
 * Opens Android's "Alarms & reminders" setting. Returning to the app triggers a
 * sync, which sets the existing reminders again with exact timing.
 */
export async function requestOnTimeReminders(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.requestExactAlarmPermissionsAsync();
  }
}

/**
 * Parses and validates notification payload data attached to Rollio reminders.
 */
export function parseNotificationData(data: unknown): ReminderNotificationData | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const record = data as Record<string, unknown>;
  const { tuitionId, tuitionName, date, scheduledEndTime } = record;
  if (
    typeof tuitionId !== 'string' ||
    !tuitionId ||
    typeof tuitionName !== 'string' ||
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    typeof scheduledEndTime !== 'string'
  ) {
    return null;
  }

  return {
    tuitionId,
    tuitionName,
    date,
    scheduledEndTime,
  };
}

/**
 * Reads reminder data from notification content. Expo's listeners expose it as
 * `data`, but Android's headless task receives the unmapped native payload,
 * where the same data is a JSON string in `dataString`.
 */
function parseNotificationContent(content: object): ReminderNotificationData | null {
  const { data, dataString } = content as { data?: unknown; dataString?: unknown };
  if (data !== undefined && data !== null) {
    return parseNotificationData(data);
  }
  if (typeof dataString !== 'string') {
    return null;
  }
  try {
    return parseNotificationData(JSON.parse(dataString));
  } catch {
    return null;
  }
}

function getScheduledTriggerTimestamp(trigger: Notifications.NotificationTrigger | null): number | null {
  if (!trigger || typeof trigger !== 'object') {
    return null;
  }
  if ('value' in trigger && typeof trigger.value === 'number') {
    return trigger.value;
  }
  if ('date' in trigger && typeof trigger.date === 'number') {
    return trigger.date;
  }
  return null;
}

/**
 * Cancels the pending scheduled notification for (tuitionId, dateKey) and
 * dismisses any already-delivered notification for that occurrence.
 */
export async function cancelOccurrenceNotification(
  tuitionId: string,
  dateKey: string
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const identifier = buildNotificationIdentifier(tuitionId, dateKey);

  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    // Ignore if the notification was not scheduled or already fired.
  }

  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const notification of presented) {
      const notifId = notification.request.identifier;
      const payload = parseNotificationData(notification.request.content.data);
      const matchesOccurrence =
        notifId === identifier ||
        (payload !== null && payload.tuitionId === tuitionId && payload.date === dateKey);
      if (matchesOccurrence) {
        await Notifications.dismissNotificationAsync(notifId);
      }
    }
  } catch {
    // Ignore errors when querying/dismissing presented notifications.
  }
}

async function runReconciliation(now: Date): Promise<void> {
  const [tuitions, attendanceRecords, existingScheduled, onTime] = await Promise.all([
    listTuitions(),
    listAllAttendance(),
    Notifications.getAllScheduledNotificationsAsync(),
    canRemindOnTime(),
  ]);

  // Alarms keep the timing they were set with, and Android deletes exact ones
  // (and stops the app) when the permission is revoked, while expo still lists
  // them. So set everything again after a change and once per process.
  const resetAll = onTimeAtLastSync !== onTime;
  onTimeAtLastSync = null;

  const plan = computeNotificationPlan({
    tuitions,
    attendanceRecords,
    now,
  });

  const desiredById = new Map(plan.map((item) => [item.identifier, item]));
  const alreadyScheduledValid = new Set<string>();

  for (const scheduled of existingScheduled) {
    if (!scheduled.identifier.startsWith(ROLLIO_NOTIFICATION_PREFIX)) {
      continue;
    }

    const desired = desiredById.get(scheduled.identifier);
    if (!desired) {
      await Notifications.cancelScheduledNotificationAsync(scheduled.identifier);
      continue;
    }

    const existingTimestamp = getScheduledTriggerTimestamp(scheduled.trigger);
    const desiredTimestamp = desired.triggerDate.getTime();
    const existingName = parseNotificationData(scheduled.content?.data)?.tuitionName;
    const isRenamed = existingName !== undefined && existingName !== desired.tuitionName;
    if (
      !isRenamed &&
      existingTimestamp !== null &&
      Math.abs(existingTimestamp - desiredTimestamp) < 1000
    ) {
      alreadyScheduledValid.add(scheduled.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(scheduled.identifier);
    }
  }

  for (const item of plan) {
    // Scheduling an existing identifier replaces its alarm.
    if (!resetAll && alreadyScheduledValid.has(item.identifier)) {
      continue;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: item.identifier,
      content: {
        title: `${item.tuitionName} — Class ended`,
        body: `Scheduled for ${formatTime12h(item.scheduledEndTime)}. Mark attendance?`,
        categoryIdentifier: NOTIFICATION_CATEGORY_ID,
        sound: 'default',
        data: {
          tuitionId: item.tuitionId,
          tuitionName: item.tuitionName,
          date: item.date,
          scheduledEndTime: item.scheduledEndTime,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
    });
  }

  onTimeAtLastSync = onTime;
}

/**
 * Reconciles the 14-day rolling local notification queue against SQLite state.
 * Serialized to prevent duplicate scheduling during concurrent startup/resume calls.
 */
export async function reconcileScheduledNotifications(now: Date = new Date()): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const previous = reconcileInFlight ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(() => runReconciliation(now));
  reconcileInFlight = next;
  try {
    await next;
  } finally {
    if (reconcileInFlight === next) {
      reconcileInFlight = null;
    }
  }
}

export interface HandleNotificationActionResult {
  handled: boolean;
  tuitionId?: string;
  date?: string;
  status?: AttendanceStatus;
}

async function dismissQuietly(identifier: string): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(identifier);
  } catch {
    // Ignore if already dismissed.
  }
}

/**
 * Handles Attended / Missed quick-action taps from foreground listeners or
 * Android's headless background notification task.
 */
export async function handleNotificationActionResponse(
  response: Notifications.NotificationResponse
): Promise<HandleNotificationActionResult> {
  const { actionIdentifier } = response;
  let status: AttendanceStatus | null = null;
  if (actionIdentifier === ACTION_MARK_ATTENDED) {
    status = 'attended';
  } else if (actionIdentifier === ACTION_MARK_MISSED) {
    status = 'missed';
  }

  if (!status) {
    return { handled: false };
  }

  const payload = parseNotificationContent(response.notification.request.content);
  if (!payload) {
    return { handled: false };
  }

  if (!(await getTuitionById(payload.tuitionId))) {
    // The tuition was deleted while its reminder was still in the shade.
    await cancelOccurrenceNotification(payload.tuitionId, payload.date);
    await dismissQuietly(response.notification.request.identifier);
    return { handled: false };
  }

  await upsertAttendance({
    tuitionId: payload.tuitionId,
    date: payload.date,
    status,
    completedAt: status === 'attended' ? completionTimestampFor(payload.date) : null,
    source: 'notification',
  });

  await cancelOccurrenceNotification(payload.tuitionId, payload.date);
  await dismissQuietly(response.notification.request.identifier);
  try {
    await reconcileScheduledNotifications();
  } catch {
    // The mark is already saved; the queue is rebuilt on next app open.
  }

  return {
    handled: true,
    tuitionId: payload.tuitionId,
    date: payload.date,
    status,
  };
}
