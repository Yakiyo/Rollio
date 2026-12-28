import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ON_ACCENT, useThemeColors } from '@/theme/colors';
import { RADIUS, TOUCH_TARGET, type } from '@/theme/layout';
import type { AttendanceRecord, AttendanceStatus, CycleStats, Tuition } from '@/types/models';
import { formatTime12h, formatTimestampTime12h, getWeekdayLabel } from '@/utils/date';
import { Button } from './Button';
import { Icon } from './Icon';
import { SlotStrip } from './RegisterCard';

function describeSchedule(tuition: Tuition): string {
  const days = tuition.schedules.map((item) => getWeekdayLabel(item.dayOfWeek)).join(', ');
  return tuition.scheduleMode === 'uniform' && tuition.uniformEndTime
    ? `${days}, ends ${formatTime12h(tuition.uniformEndTime)}`
    : days;
}

function describeRecord(record: AttendanceRecord): string {
  if (record.status === 'missed') {
    return 'Missed today';
  }
  return record.completedAt
    ? `Attended at ${formatTimestampTime12h(record.completedAt)}`
    : 'Attended today';
}

function Count({ stats }: { stats: CycleStats }) {
  const colors = useThemeColors();
  return (
    <Text style={[type.heading, styles.count, { color: colors.textPrimary }]}>
      {stats.attendedCount}
      <Text style={{ color: colors.textMuted }}>/{stats.targetClasses}</Text>
    </Text>
  );
}

interface TodayCardProps {
  tuition: Tuition;
  stats: CycleStats;
  endTime: string;
  onOpen: () => void;
  onMark: (status: AttendanceStatus) => void;
}

/** A class scheduled today that still needs an answer. */
export function TodayCard({ tuition, stats, endTime, onOpen, onMark }: TodayCardProps) {
  const colors = useThemeColors();

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityHint="Opens the register and calendar"
        style={({ pressed }) => [styles.cardInfo, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={styles.cardTop}>
          <View style={styles.grow}>
            <Text style={[type.title, { color: colors.textPrimary }]} numberOfLines={2}>
              {tuition.name}
            </Text>
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Ends {formatTime12h(endTime)}
            </Text>
          </View>
          <Count stats={stats} />
        </View>
        <SlotStrip stats={stats} color={tuition.color} />
      </Pressable>
      <View style={styles.cardActions}>
        <Button
          label="Attended"
          icon="check"
          fill={tuition.color}
          textColor={ON_ACCENT}
          onPress={() => onMark('attended')}
          accessibilityLabel={`Mark ${tuition.name} attended today`}
          style={styles.attended}
        />
        <Button
          label="Missed"
          onPress={() => onMark('missed')}
          accessibilityLabel={`Mark ${tuition.name} missed today`}
          style={styles.grow}
        />
      </View>
    </View>
  );
}

interface TuitionRowProps {
  tuition: Tuition;
  stats: CycleStats;
  todayRecord: AttendanceRecord | null;
  isLast: boolean;
  onOpen: () => void;
  onMarkAttended: () => void;
}

/** Compact row for tuitions already answered or not meeting today. */
export function TuitionRow({
  tuition,
  stats,
  todayRecord,
  isLast,
  onOpen,
  onMarkAttended,
}: TuitionRowProps) {
  const colors = useThemeColors();
  const attended = todayRecord?.status === 'attended';

  return (
    <View
      style={[
        styles.row,
        !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border },
      ]}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityHint="Opens the register and calendar"
        style={({ pressed }) => [styles.rowInfo, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={styles.rowTop}>
          <Text
            style={[type.heading, styles.grow, { color: colors.textPrimary }]}
            numberOfLines={1}
          >
            {tuition.name}
          </Text>
          <Count stats={stats} />
        </View>
        <Text
          style={[
            type.small,
            { color: todayRecord?.status === 'missed' ? colors.danger : colors.textSecondary },
          ]}
          numberOfLines={1}
        >
          {todayRecord ? describeRecord(todayRecord) : describeSchedule(tuition)}
        </Text>
        <SlotStrip stats={stats} color={tuition.color} />
      </Pressable>
      <Pressable
        onPress={onMarkAttended}
        disabled={attended}
        accessibilityRole="button"
        accessibilityLabel={
          attended ? `${tuition.name} attended today` : `Mark ${tuition.name} attended today`
        }
        accessibilityState={{ disabled: attended }}
        style={({ pressed }) => [
          styles.check,
          attended
            ? { backgroundColor: tuition.color, borderColor: tuition.color }
            : { borderColor: colors.textMuted },
          { opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <Icon name="check" color={attended ? ON_ACCENT : colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  count: { fontVariant: ['tabular-nums'] },
  card: { borderRadius: RADIUS.card, padding: 18, gap: 16 },
  cardInfo: { gap: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardActions: { flexDirection: 'row', gap: 10 },
  attended: { flex: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16 },
  rowInfo: { flex: 1, gap: 5 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
