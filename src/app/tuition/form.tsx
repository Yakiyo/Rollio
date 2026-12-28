import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { OnTimeNotice } from '@/components/OnTimeNotice';
import { ScheduleEditor } from '@/components/ScheduleEditor';
import { createTuition, getTuitionById, updateTuition } from '@/db/tuitionRepo';
import { computeDefaultTarget, DEFAULT_WEEKS_PER_CYCLE } from '@/domain/cycleLogic';
import { syncReminders } from '@/services/attendanceService';
import { ON_ACCENT, TUITION_ACCENTS, useThemeColors } from '@/theme/colors';
import { GUTTER, RADIUS, TOUCH_TARGET, layout, type } from '@/theme/layout';
import type { TuitionDraft } from '@/types/models';

const MAX_TARGET = 99;

const NEW_DRAFT = {
  name: '',
  color: TUITION_ACCENTS[0].value as string,
  targetClasses: 12,
  scheduleMode: 'uniform',
  uniformEndTime: '17:00',
  reminderEnabled: true,
  schedules: [],
} satisfies TuitionDraft;

type FormDraft = TuitionDraft & { uniformEndTime: string };
interface FormErrors {
  name?: string;
  schedule?: string;
  save?: string;
}

export default function TuitionFormScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const [draft, setDraft] = useState<FormDraft>(NEW_DRAFT);
  const [loading, setLoading] = useState(Boolean(id));
  const [targetEdited, setTargetEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!id) {
      return;
    }
    let mounted = true;
    getTuitionById(id)
      .then((tuition) => {
        if (!mounted) {
          return;
        }
        if (!tuition) {
          setErrors({ save: 'This tuition is no longer here.' });
          return;
        }
        setDraft({
          ...tuition,
          uniformEndTime: tuition.uniformEndTime ?? tuition.schedules[0]?.endTime ?? '17:00',
        });
        setTargetEdited(tuition.targetClasses !== computeDefaultTarget(tuition.schedules.length));
        setLoading(false);
      })
      .catch(() => mounted && setErrors({ save: "Couldn't open this tuition." }));
    return () => {
      mounted = false;
    };
  }, [id]);

  const update = (patch: Partial<FormDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors({});
  };

  const dayCount = draft.schedules.length;
  const suggestedTarget = computeDefaultTarget(dayCount);
  const accents = TUITION_ACCENTS.some((accent) => accent.value === draft.color)
    ? TUITION_ACCENTS
    : [{ name: 'Current colour', value: draft.color }, ...TUITION_ACCENTS];

  const changeTarget = (targetClasses: number) => {
    update({ targetClasses });
    setTargetEdited(true);
  };

  const save = async () => {
    const next: FormErrors = {};
    if (!draft.name.trim()) {
      next.name = 'Enter a name.';
    }
    if (dayCount === 0) {
      next.schedule = 'Pick at least one class day.';
    }
    setErrors(next);
    if (next.name || next.schedule) {
      return;
    }

    setSaving(true);
    try {
      if (id) {
        await updateTuition(id, draft);
      } else {
        await createTuition(draft);
      }
      await syncReminders();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    } catch {
      setErrors({ save: "Couldn't save this tuition. Try again." });
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: id ? 'Edit tuition' : 'Add tuition' }} />

      {!loading && (
        <ScrollView
          contentContainerStyle={[layout.column, styles.content]}
          keyboardShouldPersistTaps="handled"
        >
          <Field title="Name">
            <TextInput
              value={draft.name}
              onChangeText={(name) => update({ name })}
              placeholder="Grade 10 Physics"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Name"
              maxLength={60}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: errors.name ? colors.danger : colors.surfaceAlt,
                  color: colors.textPrimary,
                },
              ]}
            />
            {errors.name && <ErrorText message={errors.name} />}
            <View accessibilityRole="radiogroup" style={styles.accents}>
              {accents.map(({ name, value }) => {
                const selected = value === draft.color;
                return (
                  <Pressable
                    key={value}
                    onPress={() => update({ color: value })}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    accessibilityState={{ checked: selected }}
                    style={[styles.accent, { backgroundColor: value }]}
                  >
                    {selected && <Icon name="check" color={ON_ACCENT} />}
                  </Pressable>
                );
              })}
            </View>
          </Field>

          <Field title="Class days" error={errors.schedule}>
            <ScheduleEditor
              accentColor={draft.color}
              mode={draft.scheduleMode}
              uniformEndTime={draft.uniformEndTime}
              schedules={draft.schedules}
              onChangeMode={(scheduleMode) => update({ scheduleMode })}
              onChangeUniformEndTime={(uniformEndTime) => update({ uniformEndTime })}
              onChangeSchedules={(schedules) =>
                update({
                  schedules,
                  ...(!targetEdited && schedules.length > 0
                    ? { targetClasses: computeDefaultTarget(schedules.length) }
                    : {}),
                })
              }
            />
          </Field>

          <Field title="Classes per paid cycle">
            <View style={styles.stepper}>
              <IconButton
                icon="remove"
                label="One class fewer"
                color={colors.textPrimary}
                background={colors.surfaceAlt}
                disabled={draft.targetClasses <= 1}
                onPress={() => changeTarget(draft.targetClasses - 1)}
              />
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.target, { color: colors.textPrimary }]}
              >
                {draft.targetClasses}
              </Text>
              <IconButton
                icon="add"
                label="One class more"
                color={colors.textPrimary}
                background={colors.surfaceAlt}
                disabled={draft.targetClasses >= MAX_TARGET}
                onPress={() => changeTarget(draft.targetClasses + 1)}
              />
            </View>
            {dayCount > 0 &&
              (draft.targetClasses === suggestedTarget ? (
                <Text style={[type.small, styles.centered, { color: colors.textSecondary }]}>
                  {dayCount} {dayCount === 1 ? 'day' : 'days'} a week for {DEFAULT_WEEKS_PER_CYCLE}{' '}
                  weeks
                </Text>
              ) : (
                <Button
                  label={`Use ${suggestedTarget} (${DEFAULT_WEEKS_PER_CYCLE} weeks)`}
                  onPress={() => {
                    update({ targetClasses: suggestedTarget });
                    setTargetEdited(false);
                  }}
                />
              ))}
          </Field>

          <View style={[styles.field, { backgroundColor: colors.surface }]}>
            <View style={styles.reminder}>
              <View style={styles.grow}>
                <Text style={[type.heading, { color: colors.textPrimary }]}>Remind me</Text>
                <Text style={[type.small, { color: colors.textSecondary }]}>
                  Asks if the class happened when it ends
                </Text>
              </View>
              <Switch
                value={draft.reminderEnabled}
                onValueChange={(reminderEnabled) => update({ reminderEnabled })}
                accessibilityLabel="Remind me"
                trackColor={{ false: colors.border, true: draft.color }}
                thumbColor="#FFFFFF"
              />
            </View>
            {draft.reminderEnabled && <OnTimeNotice />}
          </View>
        </ScrollView>
      )}

      <View
        style={[
          layout.column,
          styles.footer,
          { paddingBottom: insets.bottom + 14 },
        ]}
      >
        {errors.save && (
          <Text accessibilityLiveRegion="polite" style={[type.body, { color: colors.danger }]}>
            {errors.save}
          </Text>
        )}
        {!loading && (
          <Button
            label={id ? 'Save changes' : 'Add tuition'}
            fill={colors.primary}
            textColor={colors.onPrimary}
            disabled={saving}
            onPress={() => void save()}
          />
        )}
      </View>
    </View>
  );
}

interface FieldProps {
  title: string;
  error?: string;
  children: ReactNode;
}

function Field({ title, error, children }: FieldProps) {
  const colors = useThemeColors();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface }]}>
      <Text style={[type.heading, { color: colors.textPrimary }]}>{title}</Text>
      {children}
      {error && <ErrorText message={error} />}
    </View>
  );
}

function ErrorText({ message }: { message: string }) {
  const colors = useThemeColors();
  return (
    <Text accessibilityLiveRegion="polite" style={[type.small, { color: colors.danger }]}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  content: { paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 20, gap: 14 },
  field: { borderRadius: RADIUS.card, padding: 18, gap: 14 },
  input: {
    minHeight: 52,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontSize: 17,
  },
  accents: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  accent: {
    flexGrow: 1,
    flexBasis: '20%',
    height: TOUCH_TARGET - 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  target: {
    minWidth: 76,
    textAlign: 'center',
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  centered: { textAlign: 'center' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  footer: { paddingHorizontal: GUTTER, paddingTop: 12, gap: 8 },
});
