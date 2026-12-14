import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { BACKGROUND_NOTIFICATION_TASK } from './constants';
import { handleNotificationActionResponse } from './notificationService';

function isNotificationResponsePayload(
  data: unknown
): data is Notifications.NotificationResponse {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.actionIdentifier === 'string' &&
    typeof candidate.notification === 'object' &&
    candidate.notification !== null
  );
}

TaskManager.defineTask(BACKGROUND_NOTIFICATION_TASK, async ({ data, error }) => {
  if (error || !data) {
    return;
  }

  if (isNotificationResponsePayload(data)) {
    await handleNotificationActionResponse(data);
  }
});

void Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch(() => {
  // Registration is a no-op or unsupported in non-native/web test environments.
});
