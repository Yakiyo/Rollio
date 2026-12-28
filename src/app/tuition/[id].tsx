import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AttendanceCalendar } from '@/components/AttendanceCalendar';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { RegisterCard } from '@/components/RegisterCard';
import { Sheet } from '@/components/Sheet';
import { UndoBar } from '@/components/UndoBar';
import { listAttendanceByTuition } from '@/db/attendanceRepo';
import { deleteTuition, getTuitionById, startNextCycle } from '@/db/tuitionRepo';
import { computeCycleStats } from '@/domain/cycleLogic';
import { useTodayKey } from '@/hooks/useTodayKey';
import { useUndoableAttendance } from '@/hooks/useUndoableAttendance';
import { syncReminders } from '@/services/attendanceService';
import { useThemeColors } from '@/theme/colors';
import { GUTTER, RADIUS, layout, type } from '@/theme/layout';
import type { AttendanceRecord, AttendanceStatus, Tuition } from '@/types/models';
import { formatDayLabel } from '@/utils/date';
import { subscribeAttendanceRefresh } from '@/utils/refreshBus';

type OpenSheet = 'cycle' | 'delete' | null;

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : noun.endsWith('s') ? 'es' : 's'}`;
}

export default function TuitionDetailScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const todayKey = useTodayKey();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [tuition, setTuition] = useState<Tuition | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [nextTuition, nextRecords] = await Promise.all([
        getTuitionById(id),
        listAttendanceByTuition(id),
      ]);
      setTuition(nextTuition);
      setRecords(nextRecords);
      setState('ready');
    } catch {
      setState('failed');
    }
  }, [id]);
  const { notice, mark, undo } = useUndoableAttendance(load);

  useFocusEffect(
    useCallback(() => {
      void load();
      return subscribeAttendanceRefresh(() => void load());
    }, [load])
  );

  const attendedDates = useMemo(
    () =>
      records
        .filter(
          (record) =>
            record.status === 'attended' && record.cycleNumber === tuition?.currentCycle
        )
        .map((record) => record.date)
        .sort(),
    [records, tuition?.currentCycle]
  );

  if (state === 'loading') {
    return <View style={styles.screen} />;
  }
  if (!tuition) {
    return (
      <View style={[layout.column, styles.missing]}>
        <Text style={[type.body, { color: colors.textPrimary }]}>
          {state === 'failed'
            ? "Couldn't open this tuition."
            : 'This tuition is no longer here.'}
        </Text>
        {state === 'failed' && <Button label="Try again" onPress={() => void load()} />}
      </View>
    );
  }

  const stats = computeCycleStats(records, tuition.currentCycle, tuition.targetClasses);
  const nextCycle = tuition.currentCycle + 1;

  const openSheet = (next: OpenSheet) => {
    setSheetError(false);
    setSheet(next);
  };
  const runSheetAction = async (action: () => Promise<void>) => {
    setBusy(true);
    setSheetError(false);
    try {
      await action();
      setSheet(null);
    } catch {
      setSheetError(true);
    } finally {
      setBusy(false);
    }
  };
  const advanceCycle = (carryOver: boolean) =>
    void runSheetAction(async () => {
      await startNextCycle(tuition.id, carryOver, tuition.currentCycle);
      await load();
    });
  const remove = () =>
    void runSheetAction(async () => {
      await deleteTuition(tuition.id);
      await syncReminders();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    });

  const handleMark = (dateKey: string, status: AttendanceStatus | null) =>
    void mark(
      tuition.id,
      dateKey,
      status,
      dateKey === todayKey ? 'quick_button' : 'calendar',
      `${formatDayLabel(dateKey)} ${status ? `marked ${status}` : 'cleared'}`
    );

  const cycleMessage = stats.isComplete
    ? stats.overflowCount > 0
      ? `You have taught ${plural(stats.overflowCount, 'class')} beyond ${stats.targetClasses}. Carry over what hasn't been paid for, or start from zero.`
      : `Cycle ${tuition.currentCycle} is complete. The next one starts from zero.`
    : `Only ${stats.attendedCount} of ${stats.targetClasses} classes are done. The next cycle starts from zero and this one can't be reopened.`;
  const errorLine = sheetError && (
    <Text accessibilityLiveRegion="polite" style={[type.body, { color: colors.danger }]}>
      {"That didn't save. Try again."}
    </Text>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: tuition.name,
          headerRight: () => (
            <IconButton
              icon="edit"
              label="Edit tuition"
              color={colors.textPrimary}
              onPress={() => router.push(`/tuition/form?id=${tuition.id}`)}
            />
          ),
        }}
      />

      <ScrollView
        contentContainerStyle={[
          layout.column,
          styles.content,
          { paddingBottom: insets.bottom + 96 },
        ]}
      >
        <View style={styles.register}>
          <RegisterCard tuition={tuition} stats={stats} attendedDates={attendedDates} />
          {stats.isComplete && (
            <View style={[styles.due, { backgroundColor: colors.due }]}>
              <View>
                <Text style={[type.title, { color: colors.onDue }]}>Payment due</Text>
                <Text style={[type.body, { color: colors.onDue }]}>
                  Once you have been paid, start the next cycle.
                </Text>
              </View>
              <Button
                label={`Start cycle ${nextCycle}`}
                fill={colors.onDue}
                textColor="#FFFFFF"
                onPress={() => openSheet('cycle')}
              />
            </View>
          )}
        </View>

        <AttendanceCalendar
          tuition={tuition}
          records={records}
          todayKey={todayKey}
          onMark={handleMark}
        />

        <View style={styles.manage}>
          {!stats.isComplete && (
            <Button
              label={`Start cycle ${nextCycle} early`}
              onPress={() => openSheet('cycle')}
            />
          )}
          <Button
            label="Delete tuition"
            textColor={colors.danger}
            onPress={() => openSheet('delete')}
          />
        </View>
      </ScrollView>

      {notice && (
        <View style={[layout.column, styles.notice, { bottom: insets.bottom + 20 }]}>
          <UndoBar notice={notice} onUndo={undo} />
        </View>
      )}

      <Sheet
        visible={sheet === 'cycle'}
        title={`Start cycle ${nextCycle}?`}
        message={cycleMessage}
        onClose={() => setSheet(null)}
      >
        {errorLine}
        {stats.overflowCount > 0 && (
          <Button
            label={`Carry over ${plural(stats.overflowCount, 'class')}`}
            fill={colors.primary}
            textColor={colors.onPrimary}
            disabled={busy}
            onPress={() => advanceCycle(true)}
          />
        )}
        <Button
          label="Start from zero"
          fill={stats.overflowCount > 0 ? undefined : colors.primary}
          textColor={stats.overflowCount > 0 ? undefined : colors.onPrimary}
          disabled={busy}
          onPress={() => advanceCycle(false)}
        />
        <Button label="Cancel" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet
        visible={sheet === 'delete'}
        title={`Delete ${tuition.name}?`}
        message={`This also deletes ${plural(records.length, 'attendance mark')} and can't be undone.`}
        onClose={() => setSheet(null)}
      >
        {errorLine}
        <Button
          label="Delete tuition"
          fill={colors.danger}
          textColor={colors.onDanger}
          disabled={busy}
          onPress={remove}
        />
        <Button label="Cancel" onPress={() => setSheet(null)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: { padding: GUTTER, gap: 16 },
  content: { paddingHorizontal: GUTTER, paddingTop: 8, gap: 16 },
  register: { borderRadius: RADIUS.card, overflow: 'hidden' },
  due: { padding: 20, gap: 14 },
  manage: { gap: 10, marginTop: 8 },
  notice: {
    position: 'absolute',
    left: 0,
    right: 0,
    marginHorizontal: 'auto',
    paddingHorizontal: GUTTER,
  },
});
