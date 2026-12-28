import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { initDatabase } from '@/db/database';
import {
  configureForegroundNotificationHandler,
  ensureNotificationPermissions,
  handleNotificationActionResponse,
  setupNotificationChannelAndCategory,
} from '@/notifications/notificationService';
import { syncReminders } from '@/services/attendanceService';
import { useThemeColors } from '@/theme/colors';
import { emitAttendanceRefresh } from '@/utils/refreshBus';

configureForegroundNotificationHandler();

/**
 * Saves a notification action once. The native module keeps the last response
 * for the life of the process, so without clearing it a remounted layout would
 * replay the action over any later correction the user made.
 */
async function consumeResponse(response: Notifications.NotificationResponse): Promise<void> {
  try {
    Notifications.clearLastNotificationResponse();
    const result = await handleNotificationActionResponse(response);
    if (result.handled) {
      emitAttendanceRefresh();
    }
  } catch {
    // The day stays unmarked and can still be marked in the app.
  }
}

async function bootstrap(): Promise<void> {
  try {
    await initDatabase();
    await setupNotificationChannelAndCategory();
    await ensureNotificationPermissions();
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      await consumeResponse(lastResponse);
    }
  } catch {
    // Keep the app usable even if notification setup fails.
  }
  await syncReminders();
}

export default function RootLayout() {
  const colors = useThemeColors();

  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncReminders();
        emitAttendanceRefresh();
      }
    });
    if (Platform.OS === 'web') {
      return () => appStateSub.remove();
    }

    void bootstrap();
    const responseSub = Notifications.addNotificationResponseReceivedListener(
      (response) => void consumeResponse(response)
    );
    return () => {
      responseSub.remove();
      appStateSub.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.textPrimary,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Rollio', headerShown: false }} />
        <Stack.Screen name="tuition/[id]" options={{ title: '' }} />
        <Stack.Screen name="tuition/form" options={{ title: '', presentation: 'modal' }} />
      </Stack>
    </>
  );
}
