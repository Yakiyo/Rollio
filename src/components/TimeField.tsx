import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '@/theme/colors';
import { RADIUS, TOUCH_TARGET, type } from '@/theme/layout';
import { combineLocalDateAndTime, formatTime12h, toLocalDateKey } from '@/utils/date';

interface TimeFieldProps {
  label: string;
  /** 24-hour HH:MM */
  value: string;
  onChange: (value: string) => void;
}

function toTimeString(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);

  const handleChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS !== 'ios') {
      setOpen(false);
    }
    if (event.type === 'set' && date) {
      onChange(toTimeString(date));
    }
  };

  return (
    <View style={styles.row}>
      <Text style={[type.body, styles.label, { color: colors.textPrimary }]}>{label}</Text>
      {Platform.OS === 'web' ? (
        React.createElement('input', {
          type: 'time',
          value,
          'aria-label': `${label} end time`,
          onChange: (event: { target: { value: string } }) => {
            if (/^\d{2}:\d{2}$/.test(event.target.value)) {
              onChange(event.target.value);
            }
          },
          style: {
            minHeight: TOUCH_TARGET,
            boxSizing: 'border-box',
            padding: '0 14px',
            border: 0,
            borderRadius: RADIUS.control,
            background: colors.surfaceAlt,
            color: colors.textPrimary,
            font: '700 15px system-ui',
          },
        })
      ) : (
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${label} end time, ${formatTime12h(value)}`}
          style={[styles.value, { backgroundColor: colors.surfaceAlt }]}
        >
          <Text style={[type.label, { color: colors.textPrimary }]}>{formatTime12h(value)}</Text>
        </Pressable>
      )}
      {open && Platform.OS !== 'web' && (
        <DateTimePicker
          value={combineLocalDateAndTime(toLocalDateKey(new Date()), value)}
          mode="time"
          onChange={handleChange}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1 },
  value: {
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: RADIUS.control,
  },
});
