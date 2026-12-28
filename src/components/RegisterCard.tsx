import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ON_ACCENT, useThemeColors } from '@/theme/colors';
import type { CycleStats, Tuition } from '@/types/models';
import { parseLocalDateKey } from '@/utils/date';
import { type } from '@/theme/layout';

/** Past this many slots individual stamps are too small to read. */
const MAX_SLOTS = 40;

function columnsFor(slots: number): number {
  if (slots <= 6) {
    return slots;
  }
  return [8, 7, 6, 5].find((columns) => slots % columns === 0) ?? 8;
}

function progressLabel(stats: CycleStats): string {
  return `${stats.attendedCount} of ${stats.targetClasses} classes attended`;
}

interface SlotStripProps {
  stats: CycleStats;
  color: string;
}

/** One thin segment per class in the cycle. */
export function SlotStrip({ stats, color }: SlotStripProps) {
  const colors = useThemeColors();
  const slots = Math.max(stats.targetClasses, stats.attendedCount);

  return (
    <View accessible accessibilityLabel={progressLabel(stats)} style={styles.strip}>
      {slots > MAX_SLOTS ? (
        <View style={[styles.segment, { backgroundColor: colors.surfaceAlt }]}>
          <View
            style={[
              styles.segmentFill,
              { backgroundColor: color, width: `${stats.progressRatio * 100}%` },
            ]}
          />
        </View>
      ) : (
        Array.from({ length: slots }, (_, index) => (
          <View
            key={index}
            style={[
              styles.segment,
              {
                backgroundColor:
                  index >= stats.targetClasses
                    ? colors.due
                    : index < stats.attendedCount
                      ? color
                      : colors.surfaceAlt,
              },
            ]}
          />
        ))
      )}
    </View>
  );
}

interface RegisterCardProps {
  tuition: Tuition;
  stats: CycleStats;
  /** Attended dates in the current cycle, oldest first. */
  attendedDates: string[];
}

/** The current cycle as a register: each class taught stamps its date in a slot. */
export function RegisterCard({ tuition, stats, attendedDates }: RegisterCardProps) {
  const colors = useThemeColors();
  const slots = Math.max(stats.targetClasses, stats.attendedCount);
  const columns = columnsFor(slots);
  const rows = Math.ceil(slots / columns);
  const remaining = Math.max(0, stats.targetClasses - stats.attendedCount);

  const facts = [
    stats.overflowCount > 0 ? `${stats.overflowCount} extra` : `${remaining} to go`,
    stats.missedCount > 0 ? `${stats.missedCount} missed` : null,
  ].filter(Boolean);

  return (
    <View style={[styles.card, { backgroundColor: tuition.color }]}>
      <View accessible accessibilityLabel={progressLabel(stats)} style={styles.summary}>
        <Text style={styles.count}>{stats.attendedCount}</Text>
        <Text style={[type.heading, styles.target]}>of {stats.targetClasses} classes</Text>
        <View style={styles.facts}>
          <Text style={[type.label, styles.onAccent]}>Cycle {tuition.currentCycle}</Text>
          <Text style={[type.small, styles.onAccent]}>{facts.join(', ')}</Text>
        </View>
      </View>

      {slots > MAX_SLOTS ? (
        <View style={[styles.segment, styles.track]}>
          <View
            style={[
              styles.segmentFill,
              { backgroundColor: ON_ACCENT, width: `${stats.progressRatio * 100}%` },
            ]}
          />
        </View>
      ) : (
        <View
          style={styles.grid}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {Array.from({ length: rows }, (_, row) => (
            <View key={row} style={styles.gridRow}>
              {Array.from({ length: columns }, (__, column) => {
                const index = row * columns + column;
                if (index >= slots) {
                  return <View key={column} style={styles.slot} />;
                }
                const date = attendedDates[index];
                const isExtra = index >= stats.targetClasses;
                return (
                  <View
                    key={column}
                    style={[
                      styles.slot,
                      date ? styles.slotStamped : styles.slotEmpty,
                      isExtra && { backgroundColor: colors.due },
                    ]}
                  >
                    {date && (
                      <Text
                        style={[styles.stamp, { color: isExtra ? colors.onDue : tuition.color }]}
                        maxFontSizeMultiplier={1.2}
                      >
                        {parseLocalDateKey(date).getDate()}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, height: 8, borderRadius: 3, overflow: 'hidden' },
  segmentFill: { height: '100%' },
  track: { flex: 0, backgroundColor: 'rgba(255, 255, 255, 0.25)' },
  card: { padding: 20, gap: 16 },
  summary: { flexDirection: 'row', alignItems: 'flex-end' },
  count: {
    color: ON_ACCENT,
    fontSize: 60,
    lineHeight: 62,
    fontWeight: '800',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  target: { color: ON_ACCENT, marginLeft: 8, marginBottom: 7 },
  facts: { flex: 1, alignItems: 'flex-end', marginBottom: 7 },
  onAccent: { color: ON_ACCENT },
  grid: { gap: 6 },
  gridRow: { flexDirection: 'row', gap: 6 },
  slot: { flex: 1, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  slotEmpty: { borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.45)' },
  slotStamped: { backgroundColor: ON_ACCENT },
  stamp: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
