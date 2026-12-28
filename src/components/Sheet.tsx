import React, { type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors } from '@/theme/colors';
import { GUTTER, RADIUS, layout, type } from '@/theme/layout';

interface SheetProps {
  visible: boolean;
  title: string;
  message: string;
  onClose: () => void;
  children: ReactNode;
}

/** Bottom sheet for decisions that change or delete saved data. */
export function Sheet({ visible, title, message, onClose, children }: SheetProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: colors.scrim }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          accessibilityViewIsModal
          style={[
            layout.column,
            styles.panel,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + GUTTER },
          ]}
        >
          <Text accessibilityRole="header" style={[type.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
          <Text style={[type.body, { color: colors.textSecondary }]}>{message}</Text>
          <View style={styles.actions}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    padding: GUTTER + 4,
    gap: 8,
    borderTopLeftRadius: RADIUS.card,
    borderTopRightRadius: RADIUS.card,
  },
  actions: { gap: 10, marginTop: 12 },
});
