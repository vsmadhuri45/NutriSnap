import '@/global.css';

import { Platform } from 'react-native';

/**
 * Design tokens. Warm off-white canvas, deep ink text, one tomato accent,
 * and three macro colours used consistently everywhere (rings, bars, chips).
 */
export const Colors = {
  light: {
    background: '#F6F4EF',
    card: '#FFFFFF',
    cardAlt: '#EFECE5',
    border: '#E4E0D7',
    text: '#16181D',
    textSecondary: '#6B6F78',
    textTertiary: '#A3A6AD',
    accent: '#FF5A36',
    accentSoft: '#FFE6DF',
    onAccent: '#FFFFFF',
    protein: '#4C7DF0',
    carbs: '#F2A93B',
    fat: '#E0618C',
    fibre: '#2E9E6B',
    water: '#2A9FD6',
    success: '#2FA66A',
    warning: '#E59A1A',
    danger: '#D9433B',
    overlay: 'rgba(22,24,29,0.55)',
  },
  dark: {
    background: '#0E0F12',
    card: '#1A1C21',
    cardAlt: '#24272E',
    border: '#2C3038',
    text: '#F4F2EE',
    textSecondary: '#A2A6AF',
    textTertiary: '#6A6E77',
    accent: '#FF6B4A',
    accentSoft: '#3A1E17',
    onAccent: '#FFFFFF',
    protein: '#6D95F5',
    carbs: '#F5B85A',
    fat: '#EC7FA3',
    fibre: '#4FBF8A',
    water: '#4DB8EA',
    success: '#47C084',
    warning: '#F0AE3E',
    danger: '#F0645C',
    overlay: 'rgba(0,0,0,0.6)',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export const Radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', rounded: 'ui-rounded', mono: 'ui-monospace' },
  web: { sans: 'var(--font-display)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
  default: { sans: 'normal', rounded: 'normal', mono: 'monospace' },
});

export const MaxContentWidth = 560;
