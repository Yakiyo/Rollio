import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { canRemindOnTime, requestOnTimeReminders } from '@/notifications/notificationService';
import { useThemeColors } from '@/theme/colors';
import { type } from '@/theme/layout';
import { Button } from './Button';

/** Offers Android's exact-alarm setting while reminders may arrive late. */
export function OnTimeNotice() {
  const colors = useThemeColors();
  const [late, setLate] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = () => {
      canRemindOnTime()
        .then((onTime) => mounted && setLate(!onTime))
        .catch(() => undefined);
    };
    check();
    // The setting is changed outside the app, so look again on return.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        check();
      }
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  if (!late) {
    return null;
  }

  return (
    <View style={styles.notice}>
      <Text style={[type.small, { color: colors.textSecondary }]}>
        Your phone may hold reminders for up to an hour. Allow alarms for Rollio to get them on
        time.
      </Text>
      <Button
        label="Allow on-time reminders"
        onPress={() => void requestOnTimeReminders().catch(() => undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { gap: 12 },
});
