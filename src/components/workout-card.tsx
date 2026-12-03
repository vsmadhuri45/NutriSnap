import { router } from 'expo-router';
import { View } from 'react-native';

import { CheckIcon, ChevronRight, DumbbellIcon } from '@/components/icons';
import { Card, Row, T, Tap, kcal } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayKey, now, useStore } from '@/lib/store';
import { weekPlan, weekdayIndex } from '@/lib/workouts';

/** Today's workout on the Today tab: what's planned, or that it's done. */
export function WorkoutCard() {
  const c = useTheme();
  const { state } = useStore();
  const plan = state.workoutPlan;
  const t = now();
  const logs = state.workouts.filter((w) => w.day === dayKey(t));
  const done = logs.length > 0;
  const burned = logs.reduce((s, w) => s + w.kcal, 0);
  const session = plan ? weekPlan(plan)[weekdayIndex(t)] : null;

  let title: string;
  let sub: string;
  if (done) {
    title = logs.map((l) => l.title).join(' + ');
    sub = `Done · ${kcal(burned)} kcal added to today's budget`;
  } else if (!plan) {
    title = 'Get a workout plan';
    sub = 'Home or gym, with how to do every exercise';
  } else if (session) {
    title = session.title;
    sub = `Today's workout · ${session.minutes} min`;
  } else {
    title = 'Rest day';
    sub = 'Recover today, or a light stretch';
  }

  const open = () =>
    done || !session ? router.push('/workout') : router.push({ pathname: '/workout/[type]', params: { type: session.type } });

  return (
    <Tap onPress={open} accessibilityLabel={`${title}. ${sub}`}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: done ? c.success : c.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {done ? <CheckIcon color="#fff" size={18} strokeWidth={3} /> : <DumbbellIcon color={c.accent} size={20} />}
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label">{title}</T>
          <T variant="caption" tone="secondary">
            {sub}
          </T>
        </View>
        <Row>
          <ChevronRight color={c.textTertiary} size={18} />
        </Row>
      </Card>
    </Tap>
  );
}
