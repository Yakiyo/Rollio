import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TuitionCard } from '@/components/TuitionCard';
import { listAllAttendance, upsertAttendance } from '@/db/attendanceRepo';
import { listTuitions } from '@/db/tuitionRepo';
import { computeCycleStats, getScheduledEndTimeForDate } from '@/domain/cycleLogic';
import {
  cancelOccurrenceNotification,
  reconcileScheduledNotifications,
} from '@/notifications/notificationService';
import { useThemeColors } from '@/theme/colors';
import type { AttendanceRecord, Tuition } from '@/types/models';
import { toLocalDateKey } from '@/utils/date';
import { subscribeAttendanceRefresh } from '@/utils/refreshBus';

export default function HomeScreen() {
  const colors = useThemeColors();
  const router = useRouter();

  const [tuitions, setTuitions] = useState<Tuition[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadData = useCallback(async () => {
    const [loadedTuitions, loadedRecords] = await Promise.all([
      listTuitions(),
      listAllAttendance(),
    ]);
    setTuitions(loadedTuitions);
    setRecords(loadedRecords);
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return subscribeAttendanceRefresh(() => {
        void loadData();
      });
    }, [loadData])
  );

  const todayDate = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(todayDate);

  const recordsByTuition = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const record of records) {
      const list = map.get(record.tuitionId) ?? [];
      list.push(record);
      map.set(record.tuitionId, list);
    }
    return map;
  }, [records]);

  const { scheduledToday, doneToday, otherTuitions } = useMemo(() => {
    const scheduled: Tuition[] = [];
    const done: Tuition[] = [];
    const other: Tuition[] = [];

    for (const tuition of tuitions) {
      const tuitionRecords = recordsByTuition.get(tuition.id) ?? [];
      const todayRecord = tuitionRecords.find((r) => r.date === todayKey) ?? null;

      if (todayRecord) {
        done.push(tuition);
      } else if (getScheduledEndTimeForDate(tuition, todayDate)) {
        scheduled.push(tuition);
      } else {
        other.push(tuition);
      }
    }

    return { scheduledToday: scheduled, doneToday: done, otherTuitions: other };
  }, [tuitions, recordsByTuition, todayKey, todayDate]);

  const handleDoneToday = useCallback(
    async (tuition: Tuition) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const nowKey = toLocalDateKey(new Date());
      await upsertAttendance({
        tuitionId: tuition.id,
        date: nowKey,
        status: 'attended',
        completedAt: new Date().toISOString(),
        source: 'quick_button',
      });
      await cancelOccurrenceNotification(tuition.id, nowKey);
      await reconcileScheduledNotifications();
      await loadData();
    },
    [loadData]
  );

  const renderSection = (title: string, items: Tuition[]) => {
    if (items.length === 0) {
      return null;
    }
    return (
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{title}</Text>
        {items.map((tuition) => {
          const tuitionRecords = recordsByTuition.get(tuition.id) ?? [];
          const stats = computeCycleStats(
            tuitionRecords,
            tuition.currentCycle,
            tuition.targetClasses
          );
          const todayRecord = tuitionRecords.find((r) => r.date === todayKey) ?? null;

          return (
            <TuitionCard
              key={tuition.id}
              tuition={tuition}
              stats={stats}
              todayRecord={todayRecord}
              todayDate={todayDate}
              onPress={() => router.push(`/tuition/${tuition.id}`)}
              onDoneToday={() => void handleDoneToday(tuition)}
            />
          );
        })}
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: 'Rollio',
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/tuition/form')}
              style={[styles.headerAddBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.headerAddBtnText}>+ Add</Text>
            </Pressable>
          ),
        }}
      />

      {loaded && tuitions.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No tuitions yet</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Add your first tuition with its weekly schedule and monthly class target to start
            tracking attendance offline.
          </Text>
          <Pressable
            onPress={() => router.push('/tuition/form')}
            style={[styles.emptyCta, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.emptyCtaText}>+ Add Tuition</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {renderSection('Scheduled Today', scheduledToday)}
          {renderSection('Done Today', doneToday)}
          {renderSection('Other Tuitions', otherTuitions)}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerAddBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  headerAddBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyCta: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
