import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { WeekdaySchedulePicker } from '@/components/WeekdaySchedulePicker';
import { createTuition, getTuitionById, updateTuition } from '@/db/tuitionRepo';
import { computeDefaultTarget } from '@/domain/cycleLogic';
import { reconcileScheduledNotifications } from '@/notifications/notificationService';
import { TUITION_ACCENT_COLORS, useThemeColors } from '@/theme/colors';
import type { ScheduleMode, TuitionDraft, TuitionScheduleDraft } from '@/types/models';

export default function TuitionFormScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = typeof id === 'string' && id.length > 0;

  const [name, setName] = useState('');
  const [accentColor, setAccentColor] = useState<string>(TUITION_ACCENT_COLORS[0]);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('uniform');
  const [uniformEndTime, setUniformEndTime] = useState('17:00');
  const [schedules, setSchedules] = useState<TuitionScheduleDraft[]>([]);
  const [targetClassesText, setTargetClassesText] = useState('16');
  const [targetManuallyEdited, setTargetManuallyEdited] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEditing || !id) {
      return;
    }

    let mounted = true;
    void getTuitionById(id).then((tuition) => {
      if (!tuition || !mounted) {
        return;
      }
      setName(tuition.name);
      setAccentColor(tuition.color);
      setScheduleMode(tuition.scheduleMode);
      setUniformEndTime(tuition.uniformEndTime ?? tuition.schedules[0]?.endTime ?? '17:00');
      setSchedules(
        tuition.schedules.map((s) => ({ dayOfWeek: s.dayOfWeek, endTime: s.endTime }))
      );
      setTargetClassesText(String(tuition.targetClasses));
      setTargetManuallyEdited(true);
      setReminderEnabled(tuition.reminderEnabled);
    });

    return () => {
      mounted = false;
    };
  }, [id, isEditing]);

  const handleSchedulesChange = (nextSchedules: TuitionScheduleDraft[]) => {
    setSchedules(nextSchedules);
    if (!targetManuallyEdited && nextSchedules.length > 0) {
      setTargetClassesText(String(computeDefaultTarget(nextSchedules.length)));
    }
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Name required', 'Please enter a name for this tuition.');
      return;
    }
    if (schedules.length === 0) {
      Alert.alert('Schedule required', 'Select at least one weekday for this tuition.');
      return;
    }

    const parsedTarget = Number.parseInt(targetClassesText, 10);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 1) {
      Alert.alert('Invalid target', 'Monthly class target must be at least 1.');
      return;
    }

    const draft: TuitionDraft = {
      name: trimmedName,
      color: accentColor,
      targetClasses: parsedTarget,
      scheduleMode,
      uniformEndTime: scheduleMode === 'uniform' ? uniformEndTime : null,
      reminderEnabled,
      schedules,
    };

    setSaving(true);
    try {
      if (isEditing && id) {
        await updateTuition(id, draft);
      } else {
        await createTuition(draft);
      }
      await reconcileScheduledNotifications();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const suggestedTarget =
    schedules.length > 0 ? computeDefaultTarget(schedules.length) : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: isEditing ? 'Edit Tuition' : 'Add Tuition',
        }}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Tuition Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Grade 10 Physics"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Accent Color</Text>
          <View style={styles.swatchRow}>
            {TUITION_ACCENT_COLORS.map((swatch) => {
              const selected = swatch === accentColor;
              return (
                <Pressable
                  key={swatch}
                  onPress={() => setAccentColor(swatch)}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: swatch,
                      borderColor: selected ? colors.textPrimary : 'transparent',
                      borderWidth: selected ? 3 : 0,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Weekly Schedule</Text>
          <WeekdaySchedulePicker
            accentColor={accentColor}
            scheduleMode={scheduleMode}
            uniformEndTime={uniformEndTime}
            schedules={schedules}
            onChangeMode={setScheduleMode}
            onChangeUniformEndTime={setUniformEndTime}
            onChangeSchedules={handleSchedulesChange}
          />
        </View>

        <View style={styles.field}>
          <View style={styles.targetLabelRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Classes per Cycle
            </Text>
            {suggestedTarget !== null && (
              <Pressable
                onPress={() => {
                  setTargetClassesText(String(suggestedTarget));
                  setTargetManuallyEdited(false);
                }}
              >
                <Text style={[styles.suggestedText, { color: accentColor }]}>
                  Default: {suggestedTarget} ({schedules.length} days × 4)
                </Text>
              </Pressable>
            )}
          </View>
          <TextInput
            value={targetClassesText}
            onChangeText={(text) => {
              setTargetClassesText(text.replace(/[^0-9]/g, ''));
              setTargetManuallyEdited(true);
            }}
            keyboardType="number-pad"
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
        </View>

        <View
          style={[
            styles.reminderRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.reminderTextWrap}>
            <Text style={[styles.reminderTitle, { color: colors.textPrimary }]}>
              Post-Class Reminders
            </Text>
            <Text style={[styles.reminderSubtitle, { color: colors.textSecondary }]}>
              Notify at class end time with Attended / Missed actions
            </Text>
          </View>
          <Switch
            value={reminderEnabled}
            onValueChange={setReminderEnabled}
            trackColor={{ false: colors.border, true: accentColor }}
          />
        </View>

        <Pressable
          onPress={() => void handleSave()}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveButton,
            {
              backgroundColor: accentColor,
              opacity: saving || pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text style={styles.saveButtonText}>
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Tuition'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 20,
    paddingBottom: 40,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  swatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  targetLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  suggestedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  reminderTextWrap: {
    flex: 1,
    gap: 2,
  },
  reminderTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  reminderSubtitle: {
    fontSize: 12,
  },
  saveButton: {
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
