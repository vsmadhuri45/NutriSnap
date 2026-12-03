import { useState } from 'react';
import { View } from 'react-native';

import { FlameIcon } from '@/components/icons';
import { Card, Row, T, Tap, kcal } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  EXCESS_THRESHOLD_KCAL,
  LONG_SESSION_MIN,
  burnOptions,
  formatMinutes,
  type ExerciseKey,
} from '@/lib/exercise';

/**
 * Shown on Today only once the day's food goes over the calorie target.
 * Suggests how long each activity takes to burn the extra, for this weight.
 */
export function BurnCard({ eaten, goal, weightKg }: { eaten: number; goal: number; weightKg: number }) {
  const c = useTheme();
  const [picked, setPicked] = useState<ExerciseKey>('walk');
  const excess = Math.round(eaten - goal);
  if (excess < EXCESS_THRESHOLD_KCAL) return null;

  const options = burnOptions(excess, weightKg);
  const chosen = options.find((o) => o.key === picked) ?? options[0];
  const longest = Math.max(...options.map((o) => o.minutes));

  return (
    <Card style={{ gap: Spacing.three }}>
      <Row gap={Spacing.two}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <FlameIcon color={c.accent} size={20} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label">Burn the extra {kcal(excess)} kcal</T>
          <T variant="caption" tone="secondary">
            You&apos;re over today&apos;s goal. Pick one of these.
          </T>
        </View>
      </Row>

      <View
        accessibilityLiveRegion="polite"
        style={{ backgroundColor: c.accentSoft, borderRadius: Radius.md, padding: Spacing.three, gap: 2 }}>
        <T variant="number" style={{ color: c.accent }}>
          {formatMinutes(chosen.minutes)} {chosen.name}
        </T>
        <T variant="caption" tone="secondary">
          {chosen.pace}
        </T>
      </View>

      {chosen.minutes > LONG_SESSION_MIN && (
        <T variant="caption" tone="secondary">
          That&apos;s a long session. You can split it, say half today and half tomorrow, or eat a little lighter
          tomorrow instead.
        </T>
      )}

      <View style={{ gap: 4 }}>
        {options.map((o) => {
          const on = o.key === chosen.key;
          return (
            <Tap
              key={o.key}
              onPress={() => setPicked(o.key)}
              accessibilityLabel={`${formatMinutes(o.minutes)} of ${o.name}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.three,
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: Radius.sm,
                backgroundColor: on ? c.cardAlt : 'transparent',
              }}>
              <T variant="label" style={{ width: 92 }}>
                {o.label}
              </T>
              <View style={{ flex: 1, height: 6, borderRadius: Radius.pill, backgroundColor: c.cardAlt }}>
                <View
                  style={{
                    width: `${(o.minutes / longest) * 100}%`,
                    height: '100%',
                    borderRadius: Radius.pill,
                    backgroundColor: on ? c.accent : c.textTertiary,
                  }}
                />
              </View>
              <T variant="label" style={{ width: 72, textAlign: 'right', color: on ? c.accent : c.text }}>
                {formatMinutes(o.minutes)}
              </T>
            </Tap>
          );
        })}
      </View>

      <T variant="caption" tone="tertiary">
        Worked out for your weight ({Math.round(weightKg)} kg), counting only what you burn above resting. Times are
        estimates.
      </T>
    </Card>
  );
}
