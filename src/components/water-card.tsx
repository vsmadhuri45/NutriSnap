import { View } from 'react-native';

import { DropIcon, MinusIcon, PlusIcon } from '@/components/icons';
import { Card, Row, T, Tap, haptic, litres } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, now, useStore } from '@/lib/store';

const GLASS_ML = 250;

/** Today's water: one drop per 250 ml glass, tap + or − to log. */
export function WaterCard() {
  const c = useTheme();
  const { state, dispatch } = useStore();
  const day = dayKey(now());
  const ml = state.water[day] ?? 0;
  const goal = state.targets?.waterMl ?? 2500;
  const glassesGoal = Math.round(goal / GLASS_ML);
  const glasses = Math.floor(ml / GLASS_ML);
  const pct = Math.min(ml / goal, 1);
  const done = ml >= goal;

  const change = (delta: number) => {
    const next = Math.max(0, ml + delta);
    if (next === ml) return;
    haptic(next >= goal && ml < goal ? 'success' : 'light');
    dispatch({ type: 'setWater', day, ml: next });
  };

  return (
    <Card style={{ gap: Spacing.three }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={Spacing.two}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: c.cardAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <DropIcon color={c.water} size={20} filled={done} />
          </View>
          <View>
            <T variant="label">Water</T>
            <T variant="caption" tone="secondary">
              {done ? 'Goal reached, nicely done' : `${glasses} of ${glassesGoal} glasses`}
            </T>
          </View>
        </Row>
        <Row gap={4} style={{ alignItems: 'flex-end' }}>
          <T variant="number" style={{ fontSize: 18 }}>
            {litres(ml)}
          </T>
          <T variant="caption" tone="tertiary" style={{ marginBottom: 2 }}>
            / {litres(goal)}
          </T>
        </Row>
      </Row>

      <View style={{ height: 8, borderRadius: Radius.pill, backgroundColor: c.cardAlt, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: c.water, borderRadius: Radius.pill }} />
      </View>

      <Row style={{ justifyContent: 'space-between' }}>
        <Tap
          onPress={() => change(-GLASS_ML)}
          hapticKind={null}
          disabled={ml === 0}
          accessibilityLabel="Remove a glass of water"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: c.cardAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MinusIcon color={c.text} size={20} />
        </Tap>
        <View style={{ flex: 1, marginLeft: Spacing.two }}>
          <Tap
            onPress={() => change(GLASS_ML)}
            hapticKind={null}
            accessibilityLabel="Add a glass of water"
            style={{
              height: 44,
              borderRadius: Radius.pill,
              backgroundColor: c.water,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}>
            <PlusIcon color="#FFFFFF" size={18} />
            <T variant="label" style={{ color: '#FFFFFF' }}>
              Glass (250 ml)
            </T>
          </Tap>
        </View>
        <Tap
          onPress={() => change(500)}
          hapticKind={null}
          accessibilityLabel="Add a 500 ml bottle of water"
          style={{
            height: 44,
            marginLeft: Spacing.two,
            paddingHorizontal: Spacing.three,
            borderRadius: Radius.pill,
            backgroundColor: c.cardAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <T variant="label">+500 ml</T>
        </Tap>
      </Row>
    </Card>
  );
}
