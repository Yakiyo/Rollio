import '@/notifications/backgroundTask';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { initDatabase } from '@/db/database';
import {
  configureForegroundNotificationHandler,
  ensureNotificationPermissions,
  handleNotificationActionResponse,
  reconcileScheduledNotifications,
  setupNotificationChannelAndCategory,
} from '@/notifications/notificationService';
import { useThemeColors } from '@/theme/colors';
import { emitAttendanceRefresh } from '@/utils/refreshBus';

configureForegroundNotificationHandler();

export default function RootLayout() {
  const colors = useThemeColors();
  const colorScheme = useColorScheme();

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        await initDatabase();
        await setupNotificationChannelAndCategory();
        await ensureNotificationPermissions();

        const lastResponse = await Notifications.getLastNotificationResponseAsync();
        if (lastResponse && active) {
          const result = await handleNotificationActionResponse(lastResponse);
          if (result.handled) {
            emitAttendanceRefresh();
          }
        }

        if (active) {
          await reconcileScheduledNotifications();
        }
      } catch {
        // Keep app usable even if notification permissions/channels fail.
      }
    };

    void bootstrap();

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      void handleNotificationActionResponse(response).then((result) => {
        if (result.handled) {
          emitAttendanceRefresh();
        }
      });
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void reconcileScheduledNotifications().catch(() => undefined);
        emitAttendanceRefresh();
      }
    });

    return () => {
      active = false;
      responseSub.remove();
      appStateSub.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.textPrimary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Rollio' }} />
        <Stack.Screen name="tuition/[id]" options={{ title: 'Tuition' }} />
        <Stack.Screen
          name="tuition/form"
          options={{
            title: 'Tuition',
            presentation: 'modal',
          }}
        />
      </Stack>
    </>
  );
}
