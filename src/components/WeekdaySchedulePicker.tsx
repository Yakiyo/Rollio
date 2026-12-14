import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '@/theme/colors';
import type { ScheduleMode, TuitionScheduleDraft, Weekday } from '@/types/models';
import { formatTime12h, getWeekdayLabel } from '@/utils/date';

const ALL_WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

interface WeekdaySchedulePickerProps {
  accentColor: string;
  scheduleMode: ScheduleMode;
  uniformEndTime: string;
  schedules: TuitionScheduleDraft[];
  onChangeMode: (mode: ScheduleMode) => void;
  onChangeUniformEndTime: (timeHHMM: string) => void;
  onChangeSchedules: (schedules: TuitionScheduleDraft[]) => void;
}

function timeStringToDate(timeHHMM: string): Date {
  const [hStr, mStr] = timeHHMM.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  const date = new Date();
  date.setHours(Number.isFinite(hours) ? hours : 17, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  return date;
}

function dateToTimeString(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function WeekdaySchedulePicker({
  accentColor,
  scheduleMode,
  uniformEndTime,
  schedules,
  onChangeMode,
  onChangeUniformEndTime,
  onChangeSchedules,
}: WeekdaySchedulePickerProps) {
  const colors = useThemeColors();
  const [pickerTarget, setPickerTarget] = useState<'uniform' | Weekday | null>(null);

  const selectedMap = new Map<Weekday, string>(schedules.map((s) => [s.dayOfWeek, s.endTime]));

  const toggleDay = (day: Weekday) => {
    const next = new Map(selectedMap);
    if (next.has(day)) {
      next.delete(day);
    } else {
      next.set(day, uniformEndTime);
    }
    const sorted = Array.from(next.entries())
      .sort(([a], [b]) => a - b)
      .map(([dayOfWeek, endTime]) => ({ dayOfWeek, endTime }));
    onChangeSchedules(sorted);
  };

  const handleTimePicked = (event: DateTimePickerEvent, selectedDate?: Date) => {
    const target = pickerTarget;
    if (Platform.OS !== 'ios') {
      setPickerTarget(null);
    }
    if (event.type !== 'set' || !selectedDate || target === null) {
      return;
    }

    const nextTime = dateToTimeString(selectedDate);
    if (target === 'uniform') {
      onChangeUniformEndTime(nextTime);
      onChangeSchedules(schedules.map((s) => ({ ...s, endTime: nextTime })));
    } else {
      onChangeSchedules(
        schedules.map((s) => (s.dayOfWeek === target ? { ...s, endTime: nextTime } : s))
      );
    }
  };

  const pickerValue =
    pickerTarget === 'uniform'
      ? timeStringToDate(uniformEndTime)
      : pickerTarget !== null
        ? timeStringToDate(selectedMap.get(pickerTarget) ?? uniformEndTime)
        : new Date();

  return (
    <View style={styles.container}>
      <View style={styles.dayStrip}>
        {ALL_WEEKDAYS.map((day) => {
          const isSelected = selectedMap.has(day);
          return (
            <Pressable
              key={day}
              onPress={() => toggleDay(day)}
              style={[
                styles.dayChip,
                {
                  backgroundColor: isSelected ? accentColor : colors.surfaceAlt,
                  borderColor: isSelected ? accentColor : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.dayChipText,
                  { color: isSelected ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {getWeekdayLabel(day)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.modeToggle, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <Pressable
          onPress={() => onChangeMode('uniform')}
          style={[
            styles.modeButton,
            scheduleMode === 'uniform' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.modeButtonText,
              {
                color: scheduleMode === 'uniform' ? colors.textPrimary : colors.textSecondary,
              },
            ]}
          >
            Same time
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onChangeMode('custom')}
          style={[
            styles.modeButton,
            scheduleMode === 'custom' && { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[
              styles.modeButtonText,
              {
                color: scheduleMode === 'custom' ? colors.textPrimary : colors.textSecondary,
              },
            ]}
          >
            Per day
          </Text>
        </Pressable>
      </View>

      {scheduleMode === 'uniform' ? (
        <Pressable
          onPress={() => setPickerTarget('uniform')}
          style={[
            styles.timeRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.timeRowLabel, { color: colors.textSecondary }]}>
            Estimated class end time
          </Text>
          <Text style={[styles.timeRowValue, { color: accentColor }]}>
            {formatTime12h(uniformEndTime)}
          </Text>
        </Pressable>
      ) : schedules.length === 0 ? (
        <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
          Select one or more weekdays above to set end times.
        </Text>
      ) : (
        <View style={styles.customList}>
          {schedules
            .slice()
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
            .map((item) => (
              <Pressable
                key={item.dayOfWeek}
                onPress={() => setPickerTarget(item.dayOfWeek)}
                style={[
                  styles.timeRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.timeRowLabel, { color: colors.textPrimary }]}>
                  {getWeekdayLabel(item.dayOfWeek, false)}
                </Text>
                <Text style={[styles.timeRowValue, { color: accentColor }]}>
                  {formatTime12h(item.endTime)}
                </Text>
              </Pressable>
            ))}
        </View>
      )}

      {pickerTarget !== null && (
        <DateTimePicker
          value={pickerValue}
          mode="time"
          is24Hour={false}
          display="default"
          onChange={handleTimePicked}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  dayStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  customList: {
    gap: 8,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  timeRowLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  timeRowValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyHint: {
    fontSize: 13,
    paddingVertical: 6,
  },
});
