import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AttendanceCalendar } from '@/components/AttendanceCalendar';
import {
  clearAttendance,
  listAttendanceByTuition,
  upsertAttendance,
} from '@/db/attendanceRepo';
import { deleteTuition, getTuitionById, startNextCycle } from '@/db/tuitionRepo';
import { computeCycleStats } from '@/domain/cycleLogic';
import {
  cancelOccurrenceNotification,
  reconcileScheduledNotifications,
} from '@/notifications/notificationService';
import { useThemeColors } from '@/theme/colors';
import type { AttendanceRecord, AttendanceStatus, Tuition } from '@/types/models';
import { formatTimestampTime12h, toLocalDateKey } from '@/utils/date';
import { subscribeAttendanceRefresh } from '@/utils/refreshBus';

export default function TuitionDetailScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [tuition, setTuition] = useState<Tuition | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) {
      return;
    }
    const [loadedTuition, loadedRecords] = await Promise.all([
      getTuitionById(id),
      listAttendanceByTuition(id),
    ]);
    setTuition(loadedTuition);
    setRecords(loadedRecords);
    setLoaded(true);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return subscribeAttendanceRefresh(() => {
        void loadData();
      });
    }, [loadData])
  );

  const todayKey = toLocalDateKey(new Date());
  const todayRecord = useMemo(
    () => records.find((r) => r.date === todayKey) ?? null,
    [records, todayKey]
  );

  const stats = useMemo(() => {
    if (!tuition) {
      return null;
    }
    return computeCycleStats(records, tuition.currentCycle, tuition.targetClasses);
  }, [tuition, records]);

  const handleMarkDate = useCallback(
    async (
      dateKey: string,
      status: AttendanceStatus,
      source: 'quick_button' | 'calendar' = 'calendar'
    ) => {
      if (!tuition) {
        return;
      }
      if (status === 'attended') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      }

      await upsertAttendance({
        tuitionId: tuition.id,
        date: dateKey,
        status,
        completedAt: status === 'attended' ? new Date().toISOString() : null,
        source,
      });
      await cancelOccurrenceNotification(tuition.id, dateKey);
      await reconcileScheduledNotifications();
      await loadData();
    },
    [tuition, loadData]
  );

  const handleClearDate = useCallback(
    async (dateKey: string) => {
      if (!tuition) {
        return;
      }
      await clearAttendance(tuition.id, dateKey);
      await reconcileScheduledNotifications();
      await loadData();
    },
    [tuition, loadData]
  );

  const handleStartNewCycle = () => {
    if (!tuition || !stats) {
      return;
    }

    const executeReset = async (carryOverOverflow: boolean) => {
      await startNextCycle(tuition.id, carryOverOverflow);
      await loadData();
    };

    if (stats.overflowCount > 0) {
      Alert.alert(
        'Start New Cycle',
        `You have ${stats.overflowCount} extra class${
          stats.overflowCount === 1 ? '' : 'es'
        } beyond ${stats.targetClasses}. Carry ${
          stats.overflowCount === 1 ? 'it' : 'them'
        } over to Cycle ${tuition.currentCycle + 1}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Start at 0',
            onPress: () => void executeReset(false),
          },
          {
            text: `Carry over ${stats.overflowCount}`,
            onPress: () => void executeReset(true),
          },
        ]
      );
      return;
    }

    Alert.alert(
      'Start New Cycle',
      `Begin Cycle ${tuition.currentCycle + 1} at 0 / ${stats.targetClasses}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start New Cycle',
          onPress: () => void executeReset(false),
        },
      ]
    );
  };

  const handleDelete = () => {
    if (!tuition) {
      return;
    }
    Alert.alert(
      'Delete Tuition',
      `Delete "${tuition.name}" and all of its attendance history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await deleteTuition(tuition.id);
              await reconcileScheduledNotifications();
              router.back();
            })();
          },
        },
      ]
    );
  };

  if (!loaded) {
    return <View style={[styles.screen, { backgroundColor: colors.background }]} />;
  }

  if (!tuition || !stats) {
    return (
      <View style={[styles.missingWrap, { backgroundColor: colors.background }]}>
        <Text style={[styles.missingText, { color: colors.textSecondary }]}>
          Tuition not found.
        </Text>
      </View>
    );
  }

  const isAttendedToday = todayRecord?.status === 'attended';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: tuition.name,
          headerRight: () => (
            <Pressable
              onPress={() => router.push(`/tuition/form?id=${tuition.id}`)}
              style={[styles.editHeaderBtn, { backgroundColor: colors.surfaceAlt }]}
            >
              <Text style={[styles.editHeaderText, { color: colors.textPrimary }]}>Edit</Text>
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.cycleCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.cycleTopRow}>
            <View>
              <Text style={[styles.cycleTitle, { color: colors.textSecondary }]}>
                Cycle #{tuition.currentCycle}
              </Text>
              <Text style={[styles.cycleCount, { color: colors.textPrimary }]}>
                {stats.attendedCount} / {stats.targetClasses} classes
              </Text>
            </View>
            {stats.isComplete && (
              <View style={[styles.completePill, { backgroundColor: colors.successBg }]}>
                <Text style={[styles.completePillText, { color: colors.success }]}>
                  Cycle Complete
                </Text>
              </View>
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

          <View style={styles.cycleMetaRow}>
            <Text style={[styles.cycleMetaText, { color: colors.textSecondary }]}>
              Missed this cycle: {stats.missedCount}
            </Text>
            {stats.overflowCount > 0 && (
              <Text style={[styles.cycleMetaText, { color: colors.warning, fontWeight: '700' }]}>
                +{stats.overflowCount} overflow
              </Text>
            )}
          </View>

          <View style={styles.cycleActions}>
            <Pressable
              onPress={() => {
                if (!isAttendedToday) {
                  void handleMarkDate(todayKey, 'attended', 'quick_button');
                }
              }}
              disabled={isAttendedToday}
              style={[
                styles.primaryActionBtn,
                {
                  backgroundColor: isAttendedToday ? colors.successBg : tuition.color,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryActionText,
                  { color: isAttendedToday ? colors.success : '#FFFFFF' },
                ]}
              >
                {isAttendedToday
                  ? `✓ Done Today${
                      todayRecord.completedAt
                        ? ` (${formatTimestampTime12h(todayRecord.completedAt)})`
                        : ''
                    }`
                  : 'Done Today'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleStartNewCycle}
              style={[
                styles.secondaryActionBtn,
                {
                  backgroundColor: stats.isComplete ? colors.success : colors.surfaceAlt,
                  borderColor: stats.isComplete ? colors.success : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.secondaryActionText,
                  { color: stats.isComplete ? '#FFFFFF' : colors.textPrimary },
                ]}
              >
                Start New Cycle
              </Text>
            </Pressable>
          </View>
        </View>

        <AttendanceCalendar
          tuition={tuition}
          records={records}
          onMarkDate={(dateKey, status) => void handleMarkDate(dateKey, status, 'calendar')}
          onClearDate={(dateKey) => void handleClearDate(dateKey)}
        />

        <Pressable
          onPress={handleDelete}
          style={[
            styles.deleteBtn,
            { backgroundColor: colors.dangerBg, borderColor: colors.danger },
          ]}
        >
          <Text style={[styles.deleteBtnText, { color: colors.danger }]}>Delete Tuition</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    fontSize: 15,
  },
  editHeaderBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editHeaderText: {
    fontSize: 13,
    fontWeight: '700',
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  cycleCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cycleTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cycleTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cycleCount: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  completePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  completePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  cycleMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cycleMetaText: {
    fontSize: 13,
  },
  cycleActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  primaryActionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryActionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  deleteBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
