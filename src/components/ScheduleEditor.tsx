import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ON_ACCENT, useThemeColors } from '@/theme/colors';
import { TOUCH_TARGET, type } from '@/theme/layout';
import type { ScheduleMode, TuitionScheduleDraft, Weekday } from '@/types/models';
import { getWeekdayLabel } from '@/utils/date';
import { TimeField } from './TimeField';

const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

interface ScheduleEditorProps {
  accentColor: string;
  mode: ScheduleMode;
  uniformEndTime: string;
  schedules: TuitionScheduleDraft[];
  onChangeMode: (mode: ScheduleMode) => void;
  onChangeUniformEndTime: (time: string) => void;
  onChangeSchedules: (schedules: TuitionScheduleDraft[]) => void;
}

export function ScheduleEditor({
  accentColor,
  mode,
  uniformEndTime,
  schedules,
  onChangeMode,
  onChangeUniformEndTime,
  onChangeSchedules,
}: ScheduleEditorProps) {
  const colors = useThemeColors();
  const isCustom = mode === 'custom';

  const toggleDay = (day: Weekday) => {
    const without = schedules.filter((item) => item.dayOfWeek !== day);
    onChangeSchedules(
      without.length < schedules.length
        ? without
        : [...schedules, { dayOfWeek: day, endTime: uniformEndTime }].sort(
            (a, b) => a.dayOfWeek - b.dayOfWeek
          )
    );
  };

  const changeUniformTime = (time: string) => {
    onChangeUniformEndTime(time);
    onChangeSchedules(schedules.map((item) => ({ ...item, endTime: time })));
  };

  return (
    <View style={styles.container}>
      <View style={styles.days}>
        {WEEKDAYS.map((day) => {
          const selected = schedules.some((item) => item.dayOfWeek === day);
          return (
            <Pressable
              key={day}
              onPress={() => toggleDay(day)}
              accessibilityRole="checkbox"
              accessibilityLabel={getWeekdayLabel(day, false)}
              accessibilityState={{ checked: selected }}
              style={[
                styles.day,
                { backgroundColor: selected ? accentColor : colors.surfaceAlt },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.2}
                style={[
                  styles.dayText,
                  { color: selected ? ON_ACCENT : colors.textSecondary },
                ]}
              >
                {getWeekdayLabel(day)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!isCustom && (
        <TimeField label="Class ends at" value={uniformEndTime} onChange={changeUniformTime} />
      )}

      {(isCustom || schedules.length > 1) && (
        <View style={styles.row}>
          <Text style={[type.body, styles.grow, { color: colors.textPrimary }]}>
            Different time each day
          </Text>
          <Switch
            value={isCustom}
            onValueChange={(next) => onChangeMode(next ? 'custom' : 'uniform')}
            accessibilityLabel="Different time each day"
            trackColor={{ false: colors.border, true: accentColor }}
            thumbColor="#FFFFFF"
          />
        </View>
      )}

      {isCustom &&
        schedules.map((item) => (
          <TimeField
            key={item.dayOfWeek}
            label={getWeekdayLabel(item.dayOfWeek, false)}
            value={item.endTime}
            onChange={(time) =>
              onChangeSchedules(
                schedules.map((other) =>
                  other.dayOfWeek === item.dayOfWeek ? { ...other, endTime: time } : other
                )
              )
            }
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  grow: { flex: 1 },
  days: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    height: TOUCH_TARGET + 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_TARGET, gap: 12 },
});
