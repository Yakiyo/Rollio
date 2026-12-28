import * as Haptics from 'expo-haptics';
import type { AttendanceStatus } from '@/types/models';

/** Haptics are optional feedback, so an unsupported device is never an error. */
export function markHaptic(status: AttendanceStatus | null): void {
  const feedback =
    status === 'attended'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  void feedback.catch(() => undefined);
}
