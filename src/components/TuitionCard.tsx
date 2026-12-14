import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getScheduledEndTimeForDate } from '@/domain/cycleLogic';
import { useThemeColors } from '@/theme/colors';
import type { AttendanceRecord, CycleStats, Tuition } from '@/types/models';
import {
  formatTime12h,
  formatTimestampTime12h,
  getWeekdayLabel,
} from '@/utils/date';

interface TuitionCardProps {
  tuition: Tuition;
  stats: CycleStats;
  todayRecord: AttendanceRecord | null;
  todayDate: Date;
  onPress: () => void;
  onDoneToday: () => void;
}

export function TuitionCard({
  tuition,
  stats,
  todayRecord,
  todayDate,
  onPress,
  onDoneToday,
}: TuitionCardProps) {
  const colors = useThemeColors();
  const scheduledEndTime = getScheduledEndTimeForDate(tuition, todayDate);

  const weekdaySummary =
    tuition.schedules.length === 0
      ? 'No days scheduled'
      : tuition.schedules
          .slice()
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
          .map((s) => getWeekdayLabel(s.dayOfWeek))
          .join(', ');

  const timeSummary =
    tuition.scheduleMode === 'uniform' && tuition.uniformEndTime
      ? formatTime12h(tuition.uniformEndTime)
      : 'Custom times';

  const isAttendedToday = todayRecord?.status === 'attended';
  const isMissedToday = todayRecord?.status === 'missed';

  let statusText = 'Not scheduled today';
  let statusBg = colors.surfaceAlt;
  let statusColor = colors.textSecondary;

  if (isAttendedToday) {
    const timeLabel = todayRecord.completedAt
      ? formatTimestampTime12h(todayRecord.completedAt)
      : '';
    statusText = timeLabel ? `Attended · ${timeLabel}` : 'Attended today';
    statusBg = colors.successBg;
    statusColor = colors.success;
  } else if (isMissedToday) {
    statusText = 'Missed today';
    statusBg = colors.dangerBg;
    statusColor = colors.danger;
  } else if (scheduledEndTime) {
    statusText = `Ends ${formatTime12h(scheduledEndTime)}`;
    statusBg = colors.surfaceAlt;
    statusColor = colors.textPrimary;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={[styles.accentStrip, { backgroundColor: tuition.color }]} />
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.titleWrap}>
            <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
              {tuition.name}
            </Text>
            <Text style={[styles.schedule, { color: colors.textSecondary }]} numberOfLines={1}>
              {weekdaySummary} · {timeSummary}
            </Text>
          </View>
          {stats.isComplete && (
            <View style={[styles.completeBadge, { backgroundColor: colors.successBg }]}>
              <Text style={[styles.completeBadgeText, { color: colors.success }]}>
                Cycle Complete
              </Text>
            </View>
          )}
        </View>

        <View style={styles.progressSection}>
          <View style={styles.progressHeader}>
            <Text style={[styles.progressCount, { color: colors.textPrimary }]}>
              {stats.attendedCount} / {stats.targetClasses}
              <Text style={[styles.cycleLabel, { color: colors.textMuted }]}>
                {' '}
                · Cycle {tuition.currentCycle}
              </Text>
            </Text>
            {stats.overflowCount > 0 && (
              <Text style={[styles.overflowText, { color: colors.warning }]}>
                +{stats.overflowCount} extra
              </Text>
            )}
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: stats.isComplete ? colors.success : tuition.color,
                  width: `${Math.round(stats.progressRatio * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.footerRow}>
          <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
            <Text style={[styles.statusPillText, { color: statusColor }]}>{statusText}</Text>
          </View>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              if (!isAttendedToday) {
                onDoneToday();
              }
            }}
            disabled={isAttendedToday}
            style={({ pressed }) => [
              styles.doneButton,
              {
                backgroundColor: isAttendedToday ? colors.successBg : tuition.color,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.doneButtonText,
                { color: isAttendedToday ? colors.success : '#FFFFFF' },
              ]}
            >
              {isAttendedToday ? '✓ Done' : 'Done Today'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  accentStrip: {
    width: 6,
  },
  content: {
    flex: 1,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
  },
  schedule: {
    fontSize: 13,
  },
  completeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  completeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressSection: {
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressCount: {
    fontSize: 14,
    fontWeight: '700',
  },
  cycleLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  overflowText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 1,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  doneButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  doneButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
