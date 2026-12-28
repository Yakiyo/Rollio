import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AttendanceNotice } from '@/hooks/useUndoableAttendance';
import { useThemeColors } from '@/theme/colors';
import { RADIUS, TOUCH_TARGET, type } from '@/theme/layout';

interface UndoBarProps {
  notice: AttendanceNotice;
  onUndo: () => void;
}

export function UndoBar({ notice, onUndo }: UndoBarProps) {
  const colors = useThemeColors();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.bar, { backgroundColor: colors.textPrimary }]}
    >
      <Text style={[type.body, styles.message, { color: colors.background }]} numberOfLines={2}>
        {notice.message}
      </Text>
      {notice.change && (
        <Pressable onPress={onUndo} accessibilityRole="button" style={styles.undo}>
          <Text style={[type.label, styles.undoText, { color: colors.background }]}>Undo</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: TOUCH_TARGET + 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    paddingRight: 6,
    borderRadius: RADIUS.control,
  },
  message: { flex: 1, paddingVertical: 8 },
  undo: { minHeight: TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: 14 },
  undoText: { textDecorationLine: 'underline' },
});
