import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '@/theme/colors';
import type { AttendanceRecord, AttendanceStatus, Tuition, Weekday } from '@/types/models';
import {
  formatTimestampTime12h,
  getMonthGrid,
  getWeekdayLabel,
  parseLocalDateKey,
  toLocalDateKey,
} from '@/utils/date';

const WEEKDAY_HEADERS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface AttendanceCalendarProps {
  tuition: Tuition;
  records: AttendanceRecord[];
  onMarkDate: (dateKey: string, status: AttendanceStatus) => void;
  onClearDate: (dateKey: string) => void;
}

export function AttendanceCalendar({
  tuition,
  records,
  onMarkDate,
  onClearDate,
}: AttendanceCalendarProps) {
  const colors = useThemeColors();
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const scheduledDays = useMemo(
    () => new Set(tuition.schedules.map((s) => s.dayOfWeek)),
    [tuition.schedules]
  );

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const record of records) {
      map.set(record.date, record);
    }
    return map;
  }, [records]);

  const cells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedRecord = recordsByDate.get(selectedDateKey) ?? null;
  const selectedDateObj = parseLocalDateKey(selectedDateKey);
  const selectedWeekday = selectedDateObj.getDay() as Weekday;
  const isSelectedScheduled = scheduledDays.has(selectedWeekday);

  const selectedDateFormatted = `${getWeekdayLabel(selectedWeekday)}, ${
    MONTH_NAMES[selectedDateObj.getMonth()].slice(0, 3)
  } ${selectedDateObj.getDate()}, ${selectedDateObj.getFullYear()}`;

  return (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.monthHeader}>
        <Pressable
          onPress={goPrevMonth}
          style={[styles.navButton, { backgroundColor: colors.surfaceAlt }]}
        >
          <Text style={[styles.navButtonText, { color: colors.textPrimary }]}>‹</Text>
        </Pressable>
        <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
          {MONTH_NAMES[viewMonth]} {viewYear}
        </Text>
        <Pressable
          onPress={goNextMonth}
          style={[styles.navButton, { backgroundColor: colors.surfaceAlt }]}
        >
          <Text style={[styles.navButtonText, { color: colors.textPrimary }]}>›</Text>
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAY_HEADERS.map((day) => (
          <Text key={day} style={[styles.weekdayHeader, { color: colors.textMuted }]}>
            {getWeekdayLabel(day)}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          const record = recordsByDate.get(cell.dateKey);
          const isToday = cell.dateKey === todayKey;
          const isSelected = cell.dateKey === selectedDateKey;
          const isScheduled = scheduledDays.has(cell.dayOfWeek);

          const isCurrentCycleAttended =
            record?.status === 'attended' && record.cycleNumber === tuition.currentCycle;
          const isPastCycleAttended =
            record?.status === 'attended' && record.cycleNumber !== tuition.currentCycle;
          const isMissed = record?.status === 'missed';

          let cellBg = 'transparent';
          let textColor = cell.inMonth ? colors.textPrimary : colors.textMuted;
          let borderColor = 'transparent';

          if (isCurrentCycleAttended) {
            cellBg = tuition.color;
            textColor = '#FFFFFF';
          } else if (isPastCycleAttended) {
            cellBg = colors.surfaceAlt;
            borderColor = tuition.color;
            textColor = colors.textPrimary;
          } else if (isMissed) {
            cellBg = colors.dangerBg;
            textColor = colors.danger;
          } else if (isToday) {
            borderColor = colors.primary;
          }

          if (isSelected) {
            borderColor = colors.textPrimary;
          }

          return (
            <Pressable
              key={cell.dateKey}
              onPress={() => setSelectedDateKey(cell.dateKey)}
              style={styles.cellWrapper}
            >
              <View
                style={[
                  styles.cellCircle,
                  {
                    backgroundColor: cellBg,
                    borderColor,
                    borderWidth: isSelected ? 2 : isPastCycleAttended || isToday ? 1.5 : 0,
                    opacity: cell.inMonth ? 1 : 0.45,
                  },
                ]}
              >
                <Text style={[styles.cellText, { color: textColor }]}>{cell.day}</Text>
                <View
                  style={[
                    styles.scheduledDot,
                    {
                      backgroundColor: isScheduled
                        ? isCurrentCycleAttended
                          ? '#FFFFFF'
                          : tuition.color
                        : 'transparent',
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: tuition.color }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Current cycle</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[
              styles.legendSwatch,
              { backgroundColor: colors.surfaceAlt, borderColor: tuition.color, borderWidth: 1.5 },
            ]}
          />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Past cycle</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: colors.dangerBg }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>Missed</Text>
        </View>
      </View>

      <View style={[styles.actionBar, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <View style={styles.actionInfo}>
          <Text style={[styles.selectedDateLabel, { color: colors.textPrimary }]}>
            {selectedDateFormatted}
          </Text>
          <Text style={[styles.selectedMeta, { color: colors.textSecondary }]}>
            {selectedRecord
              ? selectedRecord.status === 'attended'
                ? `Attended (Cycle ${selectedRecord.cycleNumber})${
                    selectedRecord.completedAt
                      ? ` · ${formatTimestampTime12h(selectedRecord.completedAt)}`
                      : ''
                  }`
                : `Missed (Cycle ${selectedRecord.cycleNumber})`
              : isSelectedScheduled
                ? 'Scheduled class · Unmarked'
                : 'Unscheduled day · Tap Attended for makeup class'}
          </Text>
        </View>

        <View style={styles.actionButtons}>
          <Pressable
            onPress={() => onMarkDate(selectedDateKey, 'attended')}
            style={[
              styles.actionBtn,
              {
                backgroundColor:
                  selectedRecord?.status === 'attended' ? colors.success : tuition.color,
              },
            ]}
          >
            <Text style={styles.actionBtnText}>Attended</Text>
          </Pressable>

          <Pressable
            onPress={() => onMarkDate(selectedDateKey, 'missed')}
            style={[
              styles.actionBtn,
              {
                backgroundColor:
                  selectedRecord?.status === 'missed' ? colors.danger : colors.surface,
                borderColor: colors.danger,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              style={[
                styles.actionBtnText,
                { color: selectedRecord?.status === 'missed' ? '#FFFFFF' : colors.danger },
              ]}
            >
              Missed
            </Text>
          </Pressable>

          {selectedRecord && (
            <Pressable
              onPress={() => onClearDate(selectedDateKey)}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>Clear</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navButtonText: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayHeader: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellWrapper: {
    width: '14.2857%',
    aspectRatio: 1,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  cellText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scheduledDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    paddingTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 11,
  },
  actionBar: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  actionInfo: {
    gap: 2,
  },
  selectedDateLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  selectedMeta: {
    fontSize: 12,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
