import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function haptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'number';

const variantStyle: Record<Variant, TextStyle> = {
  display: { fontSize: 44, fontWeight: '700', letterSpacing: -1.2, fontFamily: Fonts?.rounded },
  number: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, fontFamily: Fonts?.rounded },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8 },
  heading: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22 },
  label: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18 },
};

export function T({
  variant = 'body',
  tone = 'primary',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: 'primary' | 'secondary' | 'tertiary' | 'accent' | 'inverse' }) {
  const c = useTheme();
  const color =
    tone === 'secondary'
      ? c.textSecondary
      : tone === 'tertiary'
        ? c.textTertiary
        : tone === 'accent'
          ? c.accent
          : tone === 'inverse'
            ? c.onAccent
            : c.text;
  return <Text {...rest} style={[{ color, fontFamily: Fonts?.sans }, variantStyle[variant], style]} />;
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: c.card,
          borderRadius: Radius.lg,
          padding: padded ? Spacing.three + 4 : 0,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Pressable that springs down a little on touch, with a light haptic. */
export function Tap({
  children,
  onPress,
  style,
  disabled,
  hapticKind = 'light',
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  hapticKind?: 'light' | 'medium' | null;
  accessibilityLabel?: string;
}) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPressIn={() => {
        scale.set(withSpring(0.96, { damping: 18, stiffness: 400 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 14, stiffness: 300 }));
      }}
      onPress={() => {
        if (hapticKind) haptic(hapticKind);
        onPress?.();
      }}>
      <Animated.View style={[style, anim, disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'dark';
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const bg =
    variant === 'primary' ? c.accent : variant === 'secondary' ? c.cardAlt : variant === 'dark' ? c.text : 'transparent';
  const fg = variant === 'primary' ? c.onAccent : variant === 'dark' ? c.background : c.text;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      hapticKind={variant === 'primary' ? 'medium' : 'light'}
      style={[
        {
          height: 56,
          borderRadius: Radius.pill,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: Spacing.two,
          paddingHorizontal: Spacing.four,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon}
          <Text style={{ color: fg, fontSize: 17, fontWeight: '600', fontFamily: Fonts?.sans }}>{title}</Text>
        </>
      )}
    </Tap>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const c = useTheme();
  const accent = color ?? c.accent;
  return (
    <Tap
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        height: 38,
        borderRadius: Radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? accent : c.cardAlt,
      }}>
      <Text style={{ color: selected ? c.onAccent : c.text, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Tap>
  );
}

export function Row({ children, style, gap = Spacing.two }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function ConfidenceDot({ level }: { level: 'high' | 'medium' | 'low' }) {
  const c = useTheme();
  const color = level === 'high' ? c.success : level === 'medium' ? c.warning : c.danger;
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

export const kcal = (n: number) => Math.round(n).toLocaleString('en-IN');
export const grams = (n: number) => `${Math.round(n)} g`;
/** 2250 -> "2.25 L", 2000 -> "2 L". */
export const litres = (ml: number) => `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
