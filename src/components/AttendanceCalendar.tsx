import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ON_ACCENT, useThemeColors } from '@/theme/colors';
import { RADIUS, type } from '@/theme/layout';
import type { AttendanceRecord, AttendanceStatus, Tuition, Weekday } from '@/types/models';
import { getScheduledEndTimeForDate } from '@/domain/cycleLogic';
import {
  formatDayLabel,
  formatTime12h,
  formatTimestampTime12h,
  getMonthGrid,
  getMonthLabel,
  getWeekdayLabel,
  parseLocalDateKey,
  toLocalDateKey,
} from '@/utils/date';
import { Button } from './Button';
import { IconButton } from './IconButton';

const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

interface AttendanceCalendarProps {
  tuition: Tuition;
  records: AttendanceRecord[];
  todayKey: string;
  onMark: (dateKey: string, status: AttendanceStatus | null) => void;
}

export function AttendanceCalendar({
  tuition,
  records,
  todayKey,
  onMark,
}: AttendanceCalendarProps) {
  const colors = useThemeColors();
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [view, setView] = useState(() => {
    const today = parseLocalDateKey(todayKey);
    return { year: today.getFullYear(), month: today.getMonth() };
  });

  const recordsByDate = useMemo(
    () => new Map(records.map((record) => [record.date, record])),
    [records]
  );
  const scheduledDays = useMemo(
    () => new Set(tuition.schedules.map((item) => item.dayOfWeek)),
    [tuition.schedules]
  );
  const cells = useMemo(() => getMonthGrid(view.year, view.month), [view]);
  const createdKey = toLocalDateKey(new Date(tuition.createdAt));

  const select = (dateKey: string) => {
    const date = parseLocalDateKey(dateKey);
    setSelectedKey(dateKey);
    setView({ year: date.getFullYear(), month: date.getMonth() });
  };
  const shiftMonth = (offset: number) => {
    const next = new Date(view.year, view.month + offset, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };

  const isTodayInView = todayKey.startsWith(
    `${view.year}-${String(view.month + 1).padStart(2, '0')}`
  );

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <DayPanel
        tuition={tuition}
        dateKey={selectedKey}
        todayKey={todayKey}
        record={recordsByDate.get(selectedKey) ?? null}
        onMark={(status) => onMark(selectedKey, status)}
      />

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.monthRow}>
        <Text
          accessibilityRole="header"
          style={[type.heading, styles.grow, { color: colors.textPrimary }]}
        >
          {getMonthLabel(view.month)} {view.year}
        </Text>
        {!(isTodayInView && selectedKey === todayKey) && (
          <IconButton
            icon="today"
            label="Go to today"
            color={colors.textPrimary}
            onPress={() => select(todayKey)}
          />
        )}
        <IconButton
          icon="chevron_left"
          label="Previous month"
          color={colors.textPrimary}
          onPress={() => shiftMonth(-1)}
        />
        <IconButton
          icon="chevron_right"
          label="Next month"
          color={colors.textPrimary}
          onPress={() => shiftMonth(1)}
        />
      </View>

      <View>
        <View style={styles.week}>
          {WEEKDAYS.map((day) => (
            <Text key={day} style={[type.small, styles.weekday, { color: colors.textMuted }]}>
              {getWeekdayLabel(day)}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {cells.map((cell) => {
            const record = recordsByDate.get(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedKey;
            const isScheduled = scheduledDays.has(cell.dayOfWeek);
            const isAttended = record?.status === 'attended';
            const isCurrent = record?.cycleNumber === tuition.currentCycle;
            const isUnmarked =
              !record && isScheduled && cell.dateKey < todayKey && cell.dateKey >= createdKey;

            const solid = isAttended && isCurrent;
            const textColor = solid
              ? ON_ACCENT
              : record?.status === 'missed'
                ? colors.danger
                : colors.textPrimary;
            const status = record
              ? `${record.status}, cycle ${record.cycleNumber}`
              : isUnmarked
                ? 'not marked'
                : isScheduled
                  ? 'class day'
                  : 'no class';

            return (
              <Pressable
                key={cell.dateKey}
                onPress={() => select(cell.dateKey)}
                accessibilityRole="button"
                accessibilityLabel={`${formatDayLabel(cell.dateKey)}, ${status}`}
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.cell,
                  { borderColor: isSelected ? colors.textPrimary : 'transparent' },
                ]}
              >
                <View
                  style={[
                    styles.day,
                    { opacity: cell.inMonth ? 1 : 0.4 },
                    solid && { backgroundColor: tuition.color },
                    isAttended && !isCurrent && { backgroundColor: colors.surfaceAlt },
                    record?.status === 'missed' && { backgroundColor: colors.dangerBg },
                    isUnmarked && [styles.unmarked, { borderColor: colors.textMuted }],
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[
                      styles.dayText,
                      { color: textColor },
                      isToday && styles.todayText,
                      record?.status === 'missed' && styles.missedText,
                    ]}
                  >
                    {cell.day}
                  </Text>
                  {!record && !isUnmarked && isScheduled && (
                    <View style={[styles.dot, { backgroundColor: colors.textMuted }]} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.legend}>
        <LegendItem label="Attended" style={{ backgroundColor: tuition.color }} />
        {tuition.currentCycle > 1 && (
          <LegendItem label="Past cycle" style={{ backgroundColor: colors.surfaceAlt }} />
        )}
        <LegendItem label="Missed" style={{ backgroundColor: colors.dangerBg }} />
        <LegendItem
          label="Not marked"
          style={{ ...styles.unmarked, borderColor: colors.textMuted }}
        />
      </View>
    </View>
  );
}

function LegendItem({ label, style }: { label: string; style: object }) {
  const colors = useThemeColors();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, style]} />
      <Text style={[type.small, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

interface DayPanelProps {
  tuition: Tuition;
  dateKey: string;
  todayKey: string;
  record: AttendanceRecord | null;
  onMark: (status: AttendanceStatus | null) => void;
}

function describeDay({
  tuition,
  dateKey,
  todayKey,
  record,
}: Omit<DayPanelProps, 'onMark'>): string {
  if (record) {
    const time = record.completedAt ? ` at ${formatTimestampTime12h(record.completedAt)}` : '';
    const cycle =
      record.cycleNumber === tuition.currentCycle ? '' : `, in cycle ${record.cycleNumber}`;
    return record.status === 'attended' ? `Attended${time}${cycle}` : `Missed${cycle}`;
  }
  if (dateKey > todayKey) {
    return 'Upcoming. Mark it missed if it is cancelled.';
  }
  const endTime = getScheduledEndTimeForDate(tuition, parseLocalDateKey(dateKey));
  if (dateKey === todayKey) {
    return endTime ? `Class ends ${formatTime12h(endTime)}` : 'No class scheduled';
  }
  const base = endTime ? 'Not marked yet' : 'No class scheduled';
  return tuition.currentCycle > 1 ? `${base}. Counts in cycle ${tuition.currentCycle}.` : base;
}

function DayPanel({ tuition, dateKey, todayKey, record, onMark }: DayPanelProps) {
  const colors = useThemeColors();
  const attended = record?.status === 'attended';
  const missed = record?.status === 'missed';
  const label = formatDayLabel(dateKey);

  return (
    <View style={styles.panel}>
      <View>
        <Text style={[type.title, { color: colors.textPrimary }]}>
          {dateKey === todayKey ? `Today, ${label}` : label}
        </Text>
        <Text style={[type.body, { color: colors.textSecondary }]}>
          {describeDay({ tuition, dateKey, todayKey, record })}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label="Attended"
          fill={missed ? undefined : tuition.color}
          textColor={missed ? undefined : ON_ACCENT}
          selected={attended}
          disabled={dateKey > todayKey && !attended}
          onPress={() => !attended && onMark('attended')}
          style={styles.action}
        />
        <Button
          label="Missed"
          fill={missed ? colors.danger : undefined}
          textColor={missed ? colors.onDanger : undefined}
          selected={missed}
          onPress={() => !missed && onMark('missed')}
          style={styles.action}
        />
        {record && <Button label="Clear" onPress={() => onMark(null)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  card: { borderRadius: RADIUS.card, padding: 18, gap: 12 },
  panel: { gap: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1 },
  divider: { height: 1, marginTop: 6 },
  monthRow: { flexDirection: 'row', alignItems: 'center' },
  week: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    height: 48,
    padding: 2,
    borderWidth: 2,
    borderRadius: 13,
  },
  day: { flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 15, fontWeight: '500', fontVariant: ['tabular-nums'] },
  todayText: { fontWeight: '900', textDecorationLine: 'underline' },
  missedText: { textDecorationLine: 'line-through' },
  unmarked: { borderWidth: 1.5, borderStyle: 'dashed' },
  dot: { position: 'absolute', bottom: 5, width: 4, height: 4, borderRadius: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 4 },
});
