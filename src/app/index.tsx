import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { TodayCard, TuitionRow } from '@/components/TuitionViews';
import { UndoBar } from '@/components/UndoBar';
import { listAllAttendance } from '@/db/attendanceRepo';
import { listTuitions } from '@/db/tuitionRepo';
import { computeCycleStats, getScheduledEndTimeForDate } from '@/domain/cycleLogic';
import { useTodayKey } from '@/hooks/useTodayKey';
import { useUndoableAttendance } from '@/hooks/useUndoableAttendance';
import { useThemeColors } from '@/theme/colors';
import { GUTTER, RADIUS, layout, type } from '@/theme/layout';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CycleStats,
  Tuition,
  Weekday,
} from '@/types/models';
import { getMonthLabel, getWeekdayLabel, parseLocalDateKey } from '@/utils/date';
import { subscribeAttendanceRefresh } from '@/utils/refreshBus';

interface BoardItem {
  tuition: Tuition;
  stats: CycleStats;
  todayRecord: AttendanceRecord | null;
  endTime: string | null;
}

interface BoardData {
  tuitions: Tuition[];
  records: AttendanceRecord[];
}

function buildBoard({ tuitions, records }: BoardData, todayKey: string): BoardItem[] {
  const today = parseLocalDateKey(todayKey);
  const byTuition = new Map<string, AttendanceRecord[]>();
  for (const record of records) {
    const list = byTuition.get(record.tuitionId) ?? [];
    list.push(record);
    byTuition.set(record.tuitionId, list);
  }
  return tuitions.map((tuition) => {
    const own = byTuition.get(tuition.id) ?? [];
    return {
      tuition,
      stats: computeCycleStats(own, tuition.currentCycle, tuition.targetClasses),
      todayRecord: own.find((record) => record.date === todayKey) ?? null,
      endTime: getScheduledEndTimeForDate(tuition, today),
    };
  });
}

function summarize(pending: number, done: number): string {
  if (pending > 0) {
    return `${pending} ${pending === 1 ? 'class' : 'classes'} to mark`;
  }
  return done > 0 ? 'All marked for today' : 'No classes today';
}

export default function HomeScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const todayKey = useTodayKey();
  const [data, setData] = useState<BoardData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tuitions, records] = await Promise.all([listTuitions(), listAllAttendance()]);
      setData({ tuitions, records });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  const { notice, mark, undo } = useUndoableAttendance(load);

  useFocusEffect(
    useCallback(() => {
      void load();
      return subscribeAttendanceRefresh(() => void load());
    }, [load])
  );

  const board = useMemo(() => (data ? buildBoard(data, todayKey) : []), [data, todayKey]);
  const pending = board
    .filter((item) => !item.todayRecord && item.endTime)
    .sort((a, b) => (a.endTime ?? '').localeCompare(b.endTime ?? ''));
  const done = board.filter((item) => item.todayRecord);
  const others = board.filter((item) => !item.todayRecord && !item.endTime);
  const due = board.filter((item) => item.stats.isComplete);

  const today = parseLocalDateKey(todayKey);
  const open = (tuition: Tuition) => router.push(`/tuition/${tuition.id}`);
  const add = () => router.push('/tuition/form');
  const markToday = (tuition: Tuition, status: AttendanceStatus) =>
    void mark(tuition.id, todayKey, status, 'quick_button', `${tuition.name} marked ${status}`);

  const renderRows = (title: string, items: BoardItem[]) =>
    items.length > 0 && (
      <View style={styles.section}>
        <Text
          accessibilityRole="header"
          style={[type.heading, styles.sectionTitle, { color: colors.textPrimary }]}
        >
          {title}
        </Text>
        <View style={[styles.list, { backgroundColor: colors.surface }]}>
          {items.map((item, index) => (
            <TuitionRow
              key={item.tuition.id}
              tuition={item.tuition}
              stats={item.stats}
              todayRecord={item.todayRecord}
              isLast={index === items.length - 1}
              onOpen={() => open(item.tuition)}
              onMarkAttended={() => markToday(item.tuition, 'attended')}
            />
          ))}
        </View>
      </View>
    );

  const isEmpty = data !== null && board.length === 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          layout.column,
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 160 },
        ]}
      >
        <View>
          <Text
            accessibilityRole="header"
            style={[type.display, { color: colors.textPrimary }]}
          >
            {getWeekdayLabel(today.getDay() as Weekday, false)}
          </Text>
          <Text style={[type.heading, { color: colors.textSecondary }]}>
            {today.getDate()} {getMonthLabel(today.getMonth())}
            {board.length > 0 && `. ${summarize(pending.length, done.length)}`}
          </Text>
        </View>

        {failed && (
          <View style={styles.message}>
            <Text style={[type.body, { color: colors.textPrimary }]}>
              {"Couldn't open your saved tuitions."}
            </Text>
            <Button label="Try again" onPress={() => void load()} />
          </View>
        )}

        {isEmpty && !failed && (
          <View style={styles.message}>
            <Text style={[type.title, { color: colors.textPrimary }]}>
              Add your first tuition
            </Text>
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Pick its class days and how many classes make a paid cycle. Rollio counts each class
              you teach and tells you when payment is due.
            </Text>
            <Button
              label="Add tuition"
              icon="add"
              fill={colors.primary}
              textColor={colors.onPrimary}
              onPress={add}
            />
          </View>
        )}

        {due.length > 0 && (
          <View style={[styles.due, { backgroundColor: colors.due }]}>
            <Text accessibilityRole="header" style={[type.heading, { color: colors.onDue }]}>
              Payment due
            </Text>
            {due.map(({ tuition, stats }) => (
              <Pressable
                key={tuition.id}
                onPress={() => open(tuition)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.dueRow, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={styles.grow}>
                  <Text style={[type.title, { color: colors.onDue }]} numberOfLines={1}>
                    {tuition.name}
                  </Text>
                  <Text style={[type.body, { color: colors.onDue }]}>
                    {stats.targetClasses} classes done
                    {stats.overflowCount > 0 && `, plus ${stats.overflowCount} extra`}
                  </Text>
                </View>
                <Icon name="chevron_right" color={colors.onDue} />
              </Pressable>
            ))}
          </View>
        )}

        {pending.map(({ tuition, stats, endTime }) => (
          <TodayCard
            key={tuition.id}
            tuition={tuition}
            stats={stats}
            endTime={endTime ?? ''}
            onOpen={() => open(tuition)}
            onMark={(status) => markToday(tuition, status)}
          />
        ))}

        {renderRows('Marked today', done)}
        {renderRows('Not today', others)}
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[layout.column, styles.floating, { bottom: insets.bottom + 20 }]}
      >
        {board.length > 0 && (
          <Button
            label="Add tuition"
            icon="add"
            fill={colors.primary}
            textColor={colors.onPrimary}
            onPress={add}
            style={styles.fab}
          />
        )}
        {notice && <UndoBar notice={notice} onUndo={undo} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  content: { paddingHorizontal: GUTTER, gap: 16 },
  message: { gap: 12, marginTop: 24 },
  due: { borderRadius: RADIUS.card, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8 },
  dueRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  section: { gap: 10, marginTop: 8 },
  sectionTitle: { marginLeft: 2 },
  list: { borderRadius: RADIUS.card, paddingHorizontal: 18 },
  floating: { position: 'absolute', left: 0, right: 0, marginHorizontal: 'auto', paddingHorizontal: GUTTER, gap: 12 },
  fab: { alignSelf: 'flex-end', minHeight: 56, paddingHorizontal: 20, borderRadius: 28 },
});
