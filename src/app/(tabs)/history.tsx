import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { WeekBars } from '@/components/charts';
import { MealRow } from '@/components/meal-row';
import { Screen } from '@/components/screen';
import { Card, Row, T, kcal } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { sumMacros } from '@/lib/nutrition-db';
import { mealsOn, now as currentTime, useStore } from '@/lib/store';

const DAY = 24 * 60 * 60 * 1000;

export default function History() {
  const { state } = useStore();
  const goal = state.targets!.kcal;
  const now = currentTime();

  const days = Array.from({ length: 7 }, (_, i) => {
    const t = now - (6 - i) * DAY;
    const meals = mealsOn(state.meals, t);
    return {
      t,
      meals,
      kcal: sumMacros(meals.map((m) => m.totals)).kcal,
      label: new Date(t).toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2),
      today: i === 6,
    };
  });
  const logged = days.filter((d) => d.kcal > 0);
  const avg = logged.length ? logged.reduce((a, d) => a + d.kcal, 0) / logged.length : 0;
  const onTarget = logged.filter((d) => Math.abs(d.kcal - goal) <= goal * 0.1).length;

  const grouped = [...days].reverse().filter((d) => d.meals.length > 0);

  return (
    <Screen>
      <T variant="title">Progress</T>
      <Animated.View entering={FadeInDown.duration(450)}>
        <Card style={{ gap: Spacing.three }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T variant="caption" tone="secondary">
                Daily average, last 7 days
              </T>
              <Row gap={6} style={{ alignItems: 'flex-end' }}>
                <T variant="display" style={{ fontSize: 36 }}>
                  {kcal(avg)}
                </T>
                <T tone="secondary" style={{ marginBottom: 6 }}>
                  kcal
                </T>
              </Row>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T variant="caption" tone="secondary">
                On target
              </T>
              <T variant="number">
                {onTarget}/{logged.length || 0}
              </T>
            </View>
          </Row>
          <WeekBars days={days} goal={goal} />
          <T variant="caption" tone="tertiary">
            &quot;On target&quot; means within 10% of your daily goal.
          </T>
        </Card>
      </Animated.View>

      {grouped.length === 0 ? (
        <T tone="secondary" style={{ textAlign: 'center', marginTop: Spacing.four }}>
          Your logged meals will show up here.
        </T>
      ) : (
        grouped.map((d) => (
          <View key={d.t} style={{ gap: Spacing.two }}>
            <Row style={{ justifyContent: 'space-between', marginTop: Spacing.two }}>
              <T variant="heading">
                {d.today ? 'Today' : new Date(d.t).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
              </T>
              <T variant="label" tone="secondary">
                {kcal(d.kcal)} kcal
              </T>
            </Row>
            {d.meals.map((m) => (
              <MealRow key={m.id} meal={m} />
            ))}
          </View>
        ))
      )}
    </Screen>
  );
}
