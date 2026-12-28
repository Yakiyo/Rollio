import { StyleSheet } from 'react-native';

export const GUTTER = 20;
export const RADIUS = { control: 14, card: 22 } as const;
export const TOUCH_TARGET = 48;

export const layout = StyleSheet.create({
  /** Keeps phone layouts readable on tablets and wide windows. */
  column: { width: '100%', maxWidth: 600, alignSelf: 'center' },
});

export const type = StyleSheet.create({
  display: { fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 21, lineHeight: 27, fontWeight: '700', letterSpacing: -0.3 },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 21 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  small: { fontSize: 13, lineHeight: 18 },
});
