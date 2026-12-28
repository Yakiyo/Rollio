import { useColorScheme } from 'react-native';

/** Every accent carries white text at 4.5:1 or better. */
export const TUITION_ACCENTS = [
  { name: 'Pine', value: '#1D6B4F' },
  { name: 'Blue', value: '#2B5BA8' },
  { name: 'Plum', value: '#7A3E8E' },
  { name: 'Brick', value: '#B0412E' },
  { name: 'Ochre', value: '#8A6100' },
  { name: 'Teal', value: '#0F6E78' },
  { name: 'Rose', value: '#B0326A' },
  { name: 'Graphite', value: '#4A5560' },
] as const;

export const ON_ACCENT = '#FFFFFF';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  /** Marigold: reserved for a finished cycle that is ready to be paid. */
  due: string;
  onDue: string;
  danger: string;
  onDanger: string;
  dangerBg: string;
  scrim: string;
}

export const LIGHT_COLORS: ThemeColors = {
  background: '#EDF1EC',
  surface: '#FFFFFF',
  surfaceAlt: '#E3EAE2',
  border: '#D0DACF',
  textPrimary: '#14231C',
  textSecondary: '#4C5D54',
  textMuted: '#63736A',
  primary: '#1D5B44',
  onPrimary: '#FFFFFF',
  due: '#F5BE3B',
  onDue: '#2B1F00',
  danger: '#B3372A',
  onDanger: '#FFFFFF',
  dangerBg: '#F9E2DD',
  scrim: 'rgba(12, 22, 17, 0.5)',
};

export const DARK_COLORS: ThemeColors = {
  background: '#0E1512',
  surface: '#18221D',
  surfaceAlt: '#26342D',
  border: '#33433B',
  textPrimary: '#EAF1EC',
  textSecondary: '#AEBDB4',
  textMuted: '#8B9C92',
  primary: '#86CFAD',
  onPrimary: '#0B2318',
  due: '#F5BE3B',
  onDue: '#2B1F00',
  danger: '#F39A8C',
  onDanger: '#35100A',
  dangerBg: '#47231D',
  scrim: 'rgba(0, 0, 0, 0.65)',
};

export function useThemeColors(): ThemeColors {
  return useColorScheme() === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}
