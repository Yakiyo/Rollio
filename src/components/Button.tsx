import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { useThemeColors } from '@/theme/colors';
import { RADIUS, TOUCH_TARGET, type } from '@/theme/layout';
import { Icon, type IconName } from './Icon';

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Solid fill. Without it the button is outlined. */
  fill?: string;
  textColor?: string;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  icon,
  fill,
  textColor,
  disabled = false,
  selected,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const colors = useThemeColors();
  const color = textColor ?? colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled, selected }}
      android_ripple={{ color: 'rgba(128, 128, 128, 0.25)' }}
      style={({ pressed }) => [
        styles.button,
        fill
          ? { backgroundColor: fill, borderColor: fill }
          : { backgroundColor: 'transparent', borderColor: colors.border },
        { opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {icon && <Icon name={icon} color={color} size={20} />}
      <Text style={[type.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
});
