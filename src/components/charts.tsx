import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Rect, Text as SvgText } from 'react-native-svg';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Row, T, kcal } from '@/components/ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Big calorie ring: eaten vs goal, animates on change. */
export function CalorieRing({ eaten, goal, size = 210 }: { eaten: number; goal: number; size?: number }) {
  const c = useTheme();
  const stroke = 16;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = goal > 0 ? Math.min(eaten / goal, 1) : 0;
  const over = eaten > goal;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [pct, progress]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - progress.value) }));
  const left = Math.round(goal - eaten);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.cardAlt} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? c.danger : c.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          animatedProps={props}
        />
      </Svg>
      <CountUp value={Math.abs(left)} variant="display" />
      <T variant="caption" tone="secondary">
        {over ? 'kcal over' : 'kcal left'}
      </T>
    </View>
  );
}

/** Number that counts up to its value. */
export function CountUp({
  value,
  variant = 'display',
  duration = 700,
  suffix = '',
}: {
  value: number;
  variant?: 'display' | 'number' | 'title';
  duration?: number;
  suffix?: string;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = Date.now();
    const from = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <T variant={variant} style={{ fontVariant: ['tabular-nums'] }}>
      {kcal(shown)}
      {suffix}
    </T>
  );
}

export function MacroBar({
  label,
  value,
  goal,
  color,
}: {
  label: string;
  value: number;
  goal: number;
  color: string;
}) {
  const c = useTheme();
  const pct = goal > 0 ? Math.min(value / goal, 1) : 0;
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="caption" tone="secondary">
        {label}
      </T>
      <View style={{ height: 8, borderRadius: Radius.pill, backgroundColor: c.cardAlt, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color, borderRadius: Radius.pill }} />
      </View>
      <Row gap={2}>
        <T variant="label">{Math.round(value)}</T>
        <T variant="caption" tone="tertiary">
          / {goal} g
        </T>
      </Row>
    </View>
  );
}

/** Seven-day bar chart of calories with a goal line. */
export function WeekBars({ days, goal }: { days: { label: string; kcal: number; today: boolean }[]; goal: number }) {
  const c = useTheme();
  const width = 320;
  const height = 170;
  const top = 16;
  const bottom = 26;
  const max = Math.max(goal * 1.25, ...days.map((d) => d.kcal), 1);
  const plotH = height - top - bottom;
  const bw = 26;
  const gap = (width - bw * days.length) / (days.length - 1);
  const goalY = top + plotH * (1 - goal / max);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {days.map((d, i) => {
        const h = Math.max(d.kcal > 0 ? 4 : 0, plotH * (d.kcal / max));
        const x = i * (bw + gap);
        const over = d.kcal > goal;
        return (
          <G key={i}>
            <Rect x={x} y={top} width={bw} height={plotH} rx={8} fill={c.cardAlt} />
            <Rect
              x={x}
              y={top + plotH - h}
              width={bw}
              height={h}
              rx={8}
              fill={over ? c.danger : d.today ? c.accent : c.text}
              opacity={d.today || over ? 1 : 0.82}
            />
            <SvgText
              x={x + bw / 2}
              y={height - 8}
              fontSize={11}
              fontWeight={d.today ? '700' : '400'}
              fill={d.today ? c.text : c.textSecondary}
              textAnchor="middle">
              {d.label}
            </SvgText>
          </G>
        );
      })}
      <Rect x={0} y={goalY} width={width} height={1.5} fill={c.textSecondary} opacity={0.7} />
      <Rect x={0} y={goalY - 15} width={66} height={14} rx={4} fill={c.card} />
      <SvgText x={4} y={goalY - 4} fontSize={10} fill={c.textSecondary} textAnchor="start">
        {`goal ${kcal(goal)}`}
      </SvgText>
    </Svg>
  );
}
